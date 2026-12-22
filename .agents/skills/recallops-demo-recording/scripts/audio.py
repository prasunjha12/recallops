"""Create per-clip narration or transcribe recorded speech with ElevenLabs."""
import argparse, base64, json, os, re, subprocess, textwrap, uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import quote

def post(route, body, mime):
    req = Request('https://api.elevenlabs.io/v1/'+route, data=body,
                  headers={'xi-api-key':os.environ['ELEVENLABS_API_KEY'],'Content-Type':mime})
    with urlopen(req, timeout=180) as resp:
        return json.load(resp)

def stamp(t):
    seconds, ms = divmod(round(t*1000),1000)
    minutes, sec = divmod(seconds,60)
    hours, minute = divmod(minutes,60)
    return f'{hours:02}:{minute:02}:{sec:02},{ms:03}'

def captions(words):
    lines, group = [], []
    def emit():
        phrase = ' '.join(w[0] for w in group)
        lines.append(f'{len(lines)+1}\n{stamp(group[0][1])} --> {stamp(group[-1][2])}\n{textwrap.fill(phrase, 40)}\n')
    for word in words:
        if group and (word[2]-group[0][1]>5 or word[1]-group[-1][2]>0.8 or
                      len(' '.join(w[0] for w in group+[word]))>72):
            emit()
            group = []
        group.append(word)
    if group:
        emit()
    if not lines:
        raise ValueError('No timed words available')
    return '\n'.join(lines)

def run(mode, source, out):
    if not os.getenv('ELEVENLABS_API_KEY'):
        raise SystemExit('Configure ELEVENLABS_API_KEY securely.')
    if out.exists() and any(out.iterdir()):
        raise SystemExit('Use a fresh output directory.')
    out.mkdir(parents=True,exist_ok=True)
    if mode=='narrate':
        voice = os.getenv('ELEVENLABS_VOICE_ID')
        if not voice:
            raise SystemExit('Configure ELEVENLABS_VOICE_ID.')
        script = source.read_text().strip()
        if not script:
            raise ValueError('Empty narration')
        data = post('text-to-speech/'+quote(voice,safe='')+'/with-timestamps?output_format=mp3_44100_128',
                    json.dumps(dict(text=script,model_id='eleven_multilingual_v2')).encode(),'application/json')
        (out/'voice.mp3').write_bytes(base64.b64decode(data['audio_base64']))
        a = data.get('alignment') or data['normalized_alignment']
        words = [(m.group(),a['character_start_times_seconds'][m.start()],
                  a['character_end_times_seconds'][m.end()-1])
                 for m in re.finditer(r'\S+', ''.join(a['characters']))]
    else:
        audio = subprocess.check_output(['ffmpeg','-v','error','-i',str(source),'-map','0:a:0',
                                         '-ac','1','-ar','16000','-f','flac','pipe:1'])
        b = uuid.uuid4().hex
        body = (f'--{b}\r\nContent-Disposition: form-data; name="model_id"\r\n\r\nscribe_v2\r\n'
                f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="clip.flac"\r\n'
                'Content-Type: audio/flac\r\n\r\n').encode()+audio+f'\r\n--{b}--\r\n'.encode()
        data = post('speech-to-text', body, 'multipart/form-data; boundary='+b)
        script = data['text']
        words = [(w['text'],w['start'],w['end']) for w in data['words'] if w['type']=='word']
    (out/'transcript.txt').write_text(script+'\n')
    (out/'captions.srt').write_text(captions(words))

if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('mode',choices=['narrate','transcribe'])
    p.add_argument('source',type=Path)
    p.add_argument('out',type=Path)
    run(**vars(p.parse_args()))

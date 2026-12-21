// Small DOM equivalents for local feature checks. Never loaded by Forge.
import React from 'react';

/** @typedef {{children?:React.ReactNode, id?:string, testId?:string, 'data-testid'?:string}} Base */
/** @param {Base} props */
const attrs = props => ({ id: props.id, 'data-testid': props['data-testid'] ?? props.testId });

/** @param {Base} props */
export const Box = props => <div {...attrs(props)}>{props.children}</div>;
/** @param {Base} props */
export const Stack = props => <div className="stack" {...attrs(props)}>{props.children}</div>;
/** @param {Base} props */
export const Inline = props => <div className="inline" {...attrs(props)}>{props.children}</div>;
/** @param {Base} props */
export const Text = props => <span {...attrs(props)}>{props.children}</span>;
/** @param {Base & {as?:'h1'|'h2'|'h3'|'h4'|'h5'|'h6'}} props */
export function Heading(props) {
  const Tag = props.as ?? 'h2';
  return <Tag {...attrs(props)}>{props.children}</Tag>;
}
/** @param {Base & React.ButtonHTMLAttributes<HTMLButtonElement> & {isDisabled?:boolean, isLoading?:boolean}} props */
export const Button = props => <button {...attrs(props)} type={props.type ?? 'button'}
  disabled={props.isDisabled || props.isLoading} onClick={props.onClick}>{props.children}</button>;
/** @param {Base & {htmlFor?:string}} props */
export const Label = props => <label {...attrs(props)} htmlFor={props.htmlFor}>{props.children}</label>;
/** @param {Base & React.InputHTMLAttributes<HTMLInputElement> & {isDisabled?:boolean, isRequired?:boolean}} props */
export const Textfield = props => <input {...attrs(props)} type={props.type} name={props.name}
  value={props.value} defaultValue={props.defaultValue} onChange={props.onChange}
  disabled={props.isDisabled} required={props.isRequired} placeholder={props.placeholder} />;
/** @param {Base & React.TextareaHTMLAttributes<HTMLTextAreaElement> & {isDisabled?:boolean}} props */
export const TextArea = props => <textarea {...attrs(props)} name={props.name} disabled={props.isDisabled}
  value={props.value} defaultValue={props.defaultValue} onChange={props.onChange} placeholder={props.placeholder} />;
/** @typedef {{value:string,label:string}} Option */
/** @param {Base & {options:Option[], value?:Option, onChange?:(value:Option | undefined)=>void, isDisabled?:boolean}} props */
export const Select = props => <select {...attrs(props)} value={props.value?.value} disabled={props.isDisabled}
  onChange={e => props.onChange?.(props.options.find(o => o.value === e.target.value))}>
  {props.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
</select>;
/** @param {Base & {title?:string}} props */
export const SectionMessage = props => <section {...attrs(props)} role="status"><strong>{props.title}</strong>{props.children}</section>;
/** @param {Base} props */
export const Lozenge = props => <strong {...attrs(props)}>{props.children}</strong>;
export const Spinner = () => <span role="status">Loading…</span>;
export const xcss = (/** @type {unknown} */ styles) => styles;

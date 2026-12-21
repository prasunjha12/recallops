// Keep spacing and status colours local to the dashboard. UI Kit resolves tokens per theme.
export const dashboardTheme = Object.freeze(/** @type {const} */ ({
  section: 'space.200',
  group: 'space.100',
  inset: 'space.150',
  surface: 'color.background.neutral',
  active: 'inprogress',
  attention: 'moved',
  closed: 'success'
}));

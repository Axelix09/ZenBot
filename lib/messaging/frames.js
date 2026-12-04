export const marco = (emoji, titulo, lineas = []) =>
  [
    `┏━━•❈ ${emoji} ⌜ ${titulo} ⌝ ❈•━━┓`,
    ...lineas,
    `┗━━━•❅•°•❈•°•❅•━━━┛`
  ].join('\n');

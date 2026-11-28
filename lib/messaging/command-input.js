export function getMessageCommandText(parsedMessage) {
  const buttonId = typeof parsedMessage?.buttonId === 'string' ? parsedMessage.buttonId.trim() : '';
  if (buttonId) return buttonId;
  return typeof parsedMessage?.text === 'string' ? parsedMessage.text.trim() : '';
}

export function isPrefixedCommand(parsedMessage, prefix) {
  if (typeof prefix !== 'string' || !prefix) return false;
  return getMessageCommandText(parsedMessage).startsWith(prefix);
}

const WRAPPERS = ['ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'documentWithCaptionMessage'];

export function unwrapIncomingMessage(message) {
  let current = message;
  for (let i = 0; i < 5 && current; i++) {
    const wrapper = WRAPPERS.find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current || {};
}

export function getMessageBody(msg) {
  const body = unwrapIncomingMessage(msg?.message);
  if (!body) return '';
  if (typeof body.conversation === 'string') return body.conversation;
  for (const key of ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage']) {
    const text = body[key]?.text ?? body[key]?.caption;
    if (typeof text === 'string') return text;
  }
  return '';
}

export function getMessageCommandText(parsedMessage) {
  const buttonId = typeof parsedMessage?.buttonId === 'string' ? parsedMessage.buttonId.trim() : '';
  if (buttonId) return buttonId;
  return typeof parsedMessage?.text === 'string' ? parsedMessage.text.trim() : '';
}

export function isPrefixedCommand(parsedMessage, prefix) {
  if (typeof prefix !== 'string' || !prefix) return false;
  return getMessageCommandText(parsedMessage).startsWith(prefix);
}

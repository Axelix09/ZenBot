// Reglas puras de los sub-bots de un grupo. No importa nada: se puede probar
// con sockets falsos sin base de datos ni conexión a WhatsApp.

export const PRIMARY_COMMANDS = ['setprimary', 'primary', 'primario'];

// Devuelve el número del único bot que puede hablar en el grupo.
// Devuelve null cuando no hay un primario activo y pueden hablar todos.
export const groupSpeaker = ({
  primaryBot,
  main,
  mainOnline = false,
  mainInGroup = false,
  primaryRunning = false
} = {}) => {
  if (!primaryBot) return null;
  if (primaryBot === main) return mainOnline && mainInGroup ? main : null;
  return primaryRunning ? primaryBot : null;
};

// El bot responde al mensaje si puede hablar en el grupo.
export const botAnswersGroupMessage = (current, speaker) => speaker === null || current === speaker;

// Al cambiar el primario responde un solo bot: el primario activo o, si no hay
// otro primario activo, el bot principal. Así no se duplica el mensaje.
export const shouldReplyToPrimaryChange = ({
  isSubBot = false,
  ownNumber = '',
  storedPrimary = '',
  primaryActive = false,
  mainConnected = false
} = {}) => {
  if (primaryActive && storedPrimary) return ownNumber === storedPrimary;
  return !isSubBot || !mainConnected;
};

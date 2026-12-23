


export const PRIMARY_COMMANDS = ['setprimary', 'primary', 'primario'];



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


export const botAnswersGroupMessage = (current, speaker) => speaker === null || current === speaker;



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

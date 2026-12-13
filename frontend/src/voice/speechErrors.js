/** Maps Web Speech API error codes to actionable messages. Returns null for errors that need no message. */
export function describeSpeechError(code, langName = 'this language') {
  switch (code) {
    case 'aborted': return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Click the lock icon in the address bar, allow the microphone, then try again.';
    case 'audio-capture': return 'No microphone was found. Connect a microphone and try again.';
    case 'no-speech': return "We didn't hear anything. Move closer to the microphone, reduce background noise and try again.";
    case 'network': return 'Speech recognition needs an internet connection in this browser. Check your network and try again.';
    case 'language-not-supported': return `${langName} speech recognition is not supported by this browser. Try Chrome or Edge, or type the sentence instead.`;
    case 'unsupported': return 'This browser does not support speech recognition. Use Chrome or Edge on desktop or Android, or type the sentence below.';
    case 'insecure': return 'Microphone access needs a secure page. Open the app at http://localhost:3000 or over HTTPS.';
    default: return `Speech recognition stopped unexpectedly (${code}). Please try again.`;
  }
}

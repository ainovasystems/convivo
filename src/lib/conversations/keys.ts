/**
 * ¿Esta pulsación envía el mensaje? En escritorio, Enter envía y Mayús + Enter
 * salta de línea; en el móvil, Enter salta de línea (se envía con el botón).
 * Ctrl/Cmd + Enter envía siempre. Nunca mientras se compone un carácter (IME).
 */
export function shouldSendOnEnter(
  e: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey?: boolean; nativeEvent?: { isComposing?: boolean } },
  desktop: boolean,
): boolean {
  if (e.key !== "Enter" || e.nativeEvent?.isComposing) return false;
  if (e.ctrlKey || e.metaKey) return true;
  return desktop && !e.shiftKey && !e.altKey;
}

// Iconos de la interfaz (Lucide, licencia ISC). Se importan uno por uno para no cargar el juego completo.
import layoutDashboard from 'lucide-static/icons/layout-dashboard.svg?raw';
import users from 'lucide-static/icons/users.svg?raw';
import userRound from 'lucide-static/icons/user-round.svg?raw';
import shieldCheck from 'lucide-static/icons/shield-check.svg?raw';
import logOut from 'lucide-static/icons/log-out.svg?raw';
import fileText from 'lucide-static/icons/file-text.svg?raw';
import landmark from 'lucide-static/icons/landmark.svg?raw';
import receiptText from 'lucide-static/icons/receipt-text.svg?raw';
import history from 'lucide-static/icons/history.svg?raw';
import contact from 'lucide-static/icons/contact.svg?raw';
import messageSquareWarning from 'lucide-static/icons/message-square-warning.svg?raw';
import fileLock from 'lucide-static/icons/file-lock.svg?raw';
import scrollText from 'lucide-static/icons/scroll-text.svg?raw';
import userCog from 'lucide-static/icons/user-cog.svg?raw';
import download from 'lucide-static/icons/download.svg?raw';
import pencil from 'lucide-static/icons/pencil.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import arrowLeft from 'lucide-static/icons/arrow-left.svg?raw';
import trash2 from 'lucide-static/icons/trash-2.svg?raw';
import eye from 'lucide-static/icons/eye.svg?raw';
import eyeOff from 'lucide-static/icons/eye-off.svg?raw';
import search from 'lucide-static/icons/search.svg?raw';
import calendarDays from 'lucide-static/icons/calendar-days.svg?raw';
import folderOpen from 'lucide-static/icons/folder-open.svg?raw';
import keyRound from 'lucide-static/icons/key-round.svg?raw';
import monitorSmartphone from 'lucide-static/icons/monitor-smartphone.svg?raw';
import upload from 'lucide-static/icons/upload.svg?raw';
import send from 'lucide-static/icons/send.svg?raw';
import rotateCcw from 'lucide-static/icons/rotate-ccw.svg?raw';
import chevronsUpDown from 'lucide-static/icons/chevrons-up-down.svg?raw';
import chevronUp from 'lucide-static/icons/chevron-up.svg?raw';
import chevronDown from 'lucide-static/icons/chevron-down.svg?raw';
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import inbox from 'lucide-static/icons/inbox.svg?raw';
import searchX from 'lucide-static/icons/search-x.svg?raw';
import mail from 'lucide-static/icons/mail.svg?raw';
import idCard from 'lucide-static/icons/id-card.svg?raw';
import lock from 'lucide-static/icons/lock.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import circleAlert from 'lucide-static/icons/circle-alert.svg?raw';
import calculator from 'lucide-static/icons/calculator.svg?raw';
import arrowRight from 'lucide-static/icons/arrow-right.svg?raw';
import phone from 'lucide-static/icons/phone.svg?raw';
import clock from 'lucide-static/icons/clock.svg?raw';

const ICONOS = {
  'calculator': calculator,
  'arrow-right': arrowRight,
  'phone': phone,
  'clock': clock,
  'id-card': idCard,
  'lock': lock,
  'check': check,
  'circle-alert': circleAlert,
  'mail': mail,
  'search-x': searchX,
  'inbox': inbox,
  'chevron-right': chevronRight,
  'chevron-left': chevronLeft,
  'chevron-down': chevronDown,
  'chevron-up': chevronUp,
  'chevrons-up-down': chevronsUpDown,
  'layout-dashboard': layoutDashboard,
  'users': users,
  'user-round': userRound,
  'shield-check': shieldCheck,
  'log-out': logOut,
  'file-text': fileText,
  'landmark': landmark,
  'receipt-text': receiptText,
  'history': history,
  'contact': contact,
  'message-square-warning': messageSquareWarning,
  'file-lock': fileLock,
  'scroll-text': scrollText,
  'user-cog': userCog,
  'download': download,
  'pencil': pencil,
  'plus': plus,
  'arrow-left': arrowLeft,
  'trash-2': trash2,
  'eye': eye,
  'eye-off': eyeOff,
  'search': search,
  'calendar-days': calendarDays,
  'folder-open': folderOpen,
  'key-round': keyRound,
  'monitor-smartphone': monitorSmartphone,
  'upload': upload,
  'send': send,
  'rotate-ccw': rotateCcw,
};
/** SVG decorativo: el texto del botón o enlace ya dice qué hace, por eso se oculta a los lectores de pantalla. */
export function svg(nombre) {
  const crudo = ICONOS[nombre];
  if (!crudo) throw new Error(`Icono desconocido: ${nombre}`);
  return crudo.replace(/<!--.*?-->/s, '').replace(/<svg[^>]*>/s, '<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">').trim();
}

import { Aperture, Bell, Camera, CheckSquare, Inbox, Plug } from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/', label: 'Queue', icon: Bell, end: true },
  { to: '/capture', label: 'Capture', icon: Aperture, end: false },
  { to: '/intake', label: 'Intake', icon: Camera, end: false },
  { to: '/offers', label: 'Offers', icon: Inbox, end: false },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare, end: false },
  { to: '/channels', label: 'Channels', icon: Plug, end: false },
] as const;

const configuredUrl: unknown = import.meta.env.VITE_NOCODB_URL;

export const NOCODB_URL =
  typeof configuredUrl === 'string' && configuredUrl !== '' ? configuredUrl : 'http://127.0.0.1:8080';

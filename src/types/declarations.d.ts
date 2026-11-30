/**
 * Global ambient declarations for ConsentGuard.
 * Resolves Firebase subpath types and Lucide React icons.
 */

declare module 'firebase/firestore' {
  export * from '@firebase/firestore';
}

declare module 'firebase/remote-config' {
  export * from '@firebase/remote-config';
}

declare module 'lucide-react' {
  import * as React from 'react';
  export interface LucideProps extends React.SVGAttributes<SVGElement> {
    size?: number | string;
    color?: string;
    strokeWidth?: number | string;
    className?: string;
  }
  export type LucideIcon = React.FC<LucideProps>;

  export const AlertCircle: LucideIcon;
  export const AlertTriangle: LucideIcon;
  export const ArrowLeft: LucideIcon;
  export const ArrowRight: LucideIcon;
  export const Calendar: LucideIcon;
  export const Check: LucideIcon;
  export const CheckCircle: LucideIcon;
  export const ChevronDown: LucideIcon;
  export const ChevronRight: LucideIcon;
  export const Cloud: LucideIcon;
  export const Copy: LucideIcon;
  export const Cpu: LucideIcon;
  export const CreditCard: LucideIcon;
  export const Download: LucideIcon;
  export const ExternalLink: LucideIcon;
  export const Eye: LucideIcon;
  export const EyeOff: LucideIcon;
  export const FileEdit: LucideIcon;
  export const FileQuestion: LucideIcon;
  export const FileText: LucideIcon;
  export const Hash: LucideIcon;
  export const History: LucideIcon;
  export const Info: LucideIcon;
  export const Lock: LucideIcon;
  export const LogIn: LucideIcon;
  export const LogOut: LucideIcon;
  export const Mail: LucideIcon;
  export const MapPin: LucideIcon;
  export const Phone: LucideIcon;
  export const RefreshCw: LucideIcon;
  export const Save: LucideIcon;
  export const Search: LucideIcon;
  export const Settings: LucideIcon;
  export const Shield: LucideIcon;
  export const ShieldAlert: LucideIcon;
  export const ShieldCheck: LucideIcon;
  export const Sparkles: LucideIcon;
  export const Trash2: LucideIcon;
  export const User: LucideIcon;
  export const X: LucideIcon;
}


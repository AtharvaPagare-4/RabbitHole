import {
  BookOpen,
  Building2,
  CalendarClock,
  Compass,
  Landmark,
  Lightbulb,
  MapPin,
  User,
} from 'lucide-react';
import type { EntityType } from '../types/investigation';
import { ENTITY_TYPE_META } from '../utils/constants';

interface EntityIconProps {
  type: EntityType;
  className?: string;
}

export function EntityIcon({ type, className = 'w-3.5 h-3.5' }: EntityIconProps) {
  const colorClass = ENTITY_TYPE_META[type].textClass;
  const combined = `${className} ${colorClass} shrink-0`;

  switch (type) {
    case 'Person':
      return <User className={combined} aria-hidden="true" />;
    case 'Company':
      return <Building2 className={combined} aria-hidden="true" />;
    case 'Organization':
      return <Landmark className={combined} aria-hidden="true" />;
    case 'Place':
      return <MapPin className={combined} aria-hidden="true" />;
    case 'Event':
      return <CalendarClock className={combined} aria-hidden="true" />;
    case 'Concept':
      return <Lightbulb className={combined} aria-hidden="true" />;
    case 'Publication':
      return <BookOpen className={combined} aria-hidden="true" />;
    default:
      return <Compass className={combined} aria-hidden="true" />;
  }
}

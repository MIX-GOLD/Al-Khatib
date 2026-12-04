export type Gender = 'male' | 'female';

export type ThemeId = 'andalusian' | 'olive' | 'gallery' | 'royal';

export type LayoutDirection = 'vertical' | 'horizontal';

export type CardStyle = 'ornate' | 'medallion' | 'minimal';

export type ConnectorStyle = 'curved' | 'orthogonal';

export interface FamilyMember {
  id: string;
  name: string;
  title?: string;
  gender: Gender;
  birthYear?: string;
  deathYear?: string;
  city?: string;
  bio?: string;
  motherId?: string;
  spousesSameLevel?: boolean;
  parentId: string | null;
  spouseId: string | null;
  spouseIds?: string[];
  childrenIds: string[];
}

export interface TreeDesignConfig {
  treeTitle: string;
  treeSubtitle: string;
  founderNote: string;
  theme: ThemeId;
  layoutDirection: LayoutDirection;
  cardStyle: CardStyle;
  connectorStyle: ConnectorStyle;
  showDates: boolean;
  showTitles: boolean;
  showCities: boolean;
  showOrnateBorder: boolean;
}

export interface FamilyTreeDocument {
  version: number;
  rootId: string;
  members: Record<string, FamilyMember>;
  design: TreeDesignConfig;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  canvasBg: string;
  canvasSurface: string;
  borderOuter: string;
  borderInner: string;
  titleColor: string;
  subtitleColor: string;
  cardBg: string;
  cardBorder: string;
  cardSelectedBorder: string;
  maleAccent: string;
  femaleAccent: string;
  textPrimary: string;
  textSecondary: string;
  connectorColor: string;
  marriageColor: string;
  ornamentColor: string;
  isDark: boolean;
}

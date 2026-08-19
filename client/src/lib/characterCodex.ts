import type { TalentAbilities } from '../../../shared/gameData';

export type CodexStoryId = 'jiang-yi-policy' | 'jiang-yi-first-war';

export interface CodexStoryDefinition {
  id: CodexStoryId;
  label: string;
  condition: string;
  statusText: string;
}

export interface CharacterCodexEntry {
  id: string;
  talentId: string;
  name: string;
  factionId: string;
  factionName: string;
  portraitUrl: string;
  birthYear: number;
  attributes: string[];
  strategy: number;
  biography: string;
  abilities: TalentAbilities;
  stories: CodexStoryDefinition[];
}

export const JIANG_YI_CODEX: CharacterCodexEntry = {
  id: 't-jiang-yi',
  talentId: 't-jiang-yi',
  name: '江逸',
  factionId: 'xiao',
  factionName: '蕭氏大祁',
  portraitUrl: '/manus-storage/jiangyi-character-01_4295c9ce.jpg',
  birthYear: 1397,
  attributes: ['神', '法', '兵'],
  strategy: 5,
  biography: '江逸，大祁首任相國，是大祁歷史上最具代表性的文臣人物之一，與蕭芸霽同樣出身流民，然而在祁地搖搖欲墜之時，江逸不僅在軍事上展現出驚人的天賦，亦又在朝堂上主導了大祁的改革與發展，奠定將來一統天下的基礎，同時，江逸亦是君主蕭芸霽的伴侶，兩人感情深厚也成為歷史上的佳話。',
  abilities: {
    farming: 92,
    governance: 200,
    military: 200,
    stability: 200,
    diplomacy: 200,
    engineering: 95,
  },
  stories: [
    {
      id: 'jiang-yi-policy',
      label: '故事一・相國初政',
      condition: '任命江逸為丞相，並由他主持任一項政策。',
      statusText: '故事文稿待新增',
    },
    {
      id: 'jiang-yi-first-war',
      label: '故事二・統軍初戰',
      condition: '任命江逸統領軍隊，並由他發起第一場戰爭。',
      statusText: '故事文稿待新增',
    },
  ],
};

export const CHARACTER_CODEX_ENTRIES: CharacterCodexEntry[] = [JIANG_YI_CODEX];

export function getCodexEntry(entryId: string): CharacterCodexEntry | undefined {
  return CHARACTER_CODEX_ENTRIES.find((entry) => entry.id === entryId);
}

import type { TalentAbilities } from '../../../shared/gameData';

export type CodexStoryId = 'jiang-yi-policy' | 'jiang-yi-first-war';

export interface CodexStoryDefinition {
  id: CodexStoryId;
  label: string;
  condition: string;
  statusText: string;
  content: string;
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
      label: '致君上',
      condition: '任命江逸為丞相，並由他主持任一項政策。',
      statusText: '待解鎖',
      content: `在下提筆向君上請安，秉君上，倉見一切安好

君上統兵出征在外，近日捷報頻傳，在下亦為君上欣喜。
然在下亦聞，汐州風雪刺骨，望君上謹慎，小心。
遇事不決……別那麼莽撞，還有……多聽聽周正將軍的話。

不過或許……在下想得太多。相知十年，如今君上獨當一面，果然，時光總讓人感到恍然。
君上曾說，稱君大典那日，想要一件青龍錦袍？
在下已經備好，待君上凱旋之日，親手為君上披上可好？

臣，江逸 叩首`,
    },
    {
      id: 'jiang-yi-first-war',
      label: '大井川戰報',
      condition: '由江逸統兵，對安氏丹陽進行首次宣戰並取勝，觸發安氏求和。',
      statusText: '待解鎖',
      content: `那日，蕭芸霽喜笑顏開，聽著士卒傳來的戰報，緊皺的眉頭終於舒展。

「報！大井川大捷！君上，江丞相擊潰丹陽鐵騎，我軍勝了！」

「好……好啊……江逸哥哥果然沒讓寡人失望……如此一戰，必能挫敗安士德吞併天下之心。對了，派人把新的相袍送去，就說寡人替他準備的，別讓他著涼了。」

蕭芸霽的神色突然由喜轉憂，連忙問道。

「對了，江逸哥哥……我是說，江丞相沒受傷吧……」`,
    },
  ],
};

export const CHARACTER_CODEX_ENTRIES: CharacterCodexEntry[] = [JIANG_YI_CODEX];

export function getCodexEntry(entryId: string): CharacterCodexEntry | undefined {
  return CHARACTER_CODEX_ENTRIES.find((entry) => entry.id === entryId);
}

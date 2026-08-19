import { generateTalentAbilities, type TalentAbilities } from '../../../shared/gameData';

export type CodexStoryId = 'jiang-yi-policy' | 'jiang-yi-first-war' | 'wei-ying-court-record' | 'wei-ying-wind-sickness' | 'li-zhongge-ruined-temple' | 'li-zhongge-resist-fields';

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

export const WEI_YING_CODEX: CharacterCodexEntry = {
  id: 't-wei-ying',
  talentId: 't-wei-ying',
  name: '魏英',
  factionId: 'an',
  factionName: '安氏丹陽',
  portraitUrl: '/manus-storage/wei-ying-character-02_1f3e9e42.jpg',
  birthYear: 1364,
  attributes: ['神', '法', '兵'],
  strategy: 5,
  biography: '魏英，出生於翼州，曾任尹朝邊軍上將，後選擇與故交丹陽太守安顯和共同起兵，是丹陽安氏的核心骨幹人物，期間利用與蒼狼部的戰爭經驗訓練了重裝騎兵，使丹陽安氏得以維持長達五十年的霸權',
  abilities: generateTalentAbilities(['神', '法', '兵'], 5),
  stories: [
    {
      id: 'wei-ying-court-record',
      label: '朝會記事',
      condition: '任命魏英為任一朝臣，並由他主持任一項政策。',
      statusText: '待解鎖',
      content: `今日朝會，得見少國主之雄心，也是值得欣慰

但...不知心中為何泛的慌，是啊，或許富庶的丹陽，已經讓些老人們昏頭了

聽說重葛那徒兒典當了所有家產，說要去倉見走一遭...再想想辦法

重葛這小子，雖然冒冒失失，但說的那些話倒也真實，安氏若要稱霸，依靠鐵騎足矣，可若要一統天下...這不是個謹慎的方式，看見重葛憤而離去的身影...是啊，在這官場，我何嘗不想走呢

重葛或許說的是對的，可先國主的遺願還沒實現啊...

五月初三 魏英`,
    },
    {
      id: 'wei-ying-wind-sickness',
      label: '風疾',
      condition: '由魏英完成任一項政策，並以魏英為將領完成一次軍隊訓練。',
      statusText: '待解鎖',
      content: `那日，太醫走到寡人身邊，說魏英上將軍病了

是啊...魏英從小待我如親生孩子，可他也老了...跟父親一樣...
丹陽府裡，識時務的人不多了，若真有什麼差池，我能獨當一面嗎 ?
還有...魏英將軍說白榮典那女兒有些能力，可...她才十四歲啊

算了，還是得先讓魏英將軍回朝，就說...寡人需要見他`,
    },
  ],
};

export const LI_ZHONGGE_CODEX: CharacterCodexEntry = {
  id: 't-li-zhong-ge',
  talentId: 't-li-zhong-ge',
  name: '李重葛',
  factionId: 'xiao',
  factionName: '蕭氏大祁',
  portraitUrl: '/manus-storage/li-zhongge-character-03_c5921636.jpg',
  birthYear: 1399,
  attributes: ['神', '法', '儒'],
  strategy: 5,
  biography: '李重葛，世族公子出身，原為丹陽安氏上將軍魏英之門生，然而李重葛無力於安氏朝堂日漸迂腐，被蕭芸霽的意紙求賢令驅使，決意奔赴祁國；期間，李重葛訂立了祁法三十六章，以法家之術使大祁國力劇增，此後人常說「祁之商君，後人亦往之」',
  abilities: generateTalentAbilities(['神', '法', '儒'], 5),
  stories: [
    {
      id: 'li-zhongge-ruined-temple',
      label: '破廟',
      condition: '任命李重葛為司丞，且完成玩家的第一項法家政策。',
      statusText: '待解鎖',
      content: `大雨滂沱，倉見城外一座破敗的土地廟裡，薪火明滅。
蕭芸霽解下濕透的披風，看向角落裡那位一絲不苟地整理著竹簡的青年。他身上的儒衫已被雨水打濕，但疊放文書的手指卻沒有半分抖動。
「先生深夜困於破廟，猶在苦讀？」蕭芸霽湊近火堆，隨口問道。
李重葛沒有抬頭，聲音清冷如井水：「草民並非苦讀，而是在校對縣誌中的戶籍與田畝數據。倉見三縣，虛報荒地三千頃，逃稅者逾萬人。朝廷若無鐵腕嚴刑，這江山便是一座築於沙上的空城。」
蕭芸霽眉頭一挑，頓覺有趣：「如今天下大亂，百姓求生不得，先生不談仁政撫民，開口便是嚴刑峻法，豈非雪上加霜？」
李重葛終於停下手筆，抬起那雙銳利如刀的眼睛直視蕭芸霽：「天下之所以亂，非因無仁，乃因無『法』。無規矩則無秩序，無秩序則仁政不過是鏡花水月。將軍若想建一時之功，盡可廣播虛名；若想建萬世之基——`,
    },
    {
      id: 'li-zhongge-resist-fields',
      label: '抗田',
      condition: '持有李重葛，並累計完成三項法家政策。',
      statusText: '待解鎖',
      content: `「大夫，這是樺山郡送來的卷宗。」屬官將案卷呈上，聲線微顫，「被告人是賦糧司徐克亮司丞的幼子，因私佔田畝、暴力抗稅被捕，朝中不少老臣都在為其求情……大夫是否要退回重擬？」
李重葛沒有抬頭，手中的朱砂筆在案卷上記下最後一道勾勒，墨色沉凝如血。
「法者，國之權衡，時之準繩也。」李重葛聲音平靜得沒有一絲波瀾，「功臣之血，已換得封爵食邑；法度之尊，豈容後嗣任意踐踏？若因昔日之功而廢今日之法，六司何立？大祁何以萬年？」
他將朱筆重重一落，冷聲道：
「依《大祁律》，按律籍沒家產，發配邊關。誰若再求情，以干預法司論處，一同入罪。」
屬官倒吸一口涼氣，躬身接過案卷，心中驟然明白——在這個人眼裡，沒有王侯將相，只有大祁的律條。`,
    },
  ],
};

export const CHARACTER_CODEX_ENTRIES: CharacterCodexEntry[] = [JIANG_YI_CODEX, WEI_YING_CODEX, LI_ZHONGGE_CODEX];

export function getCodexEntry(entryId: string): CharacterCodexEntry | undefined {
  return CHARACTER_CODEX_ENTRIES.find((entry) => entry.id === entryId);
}

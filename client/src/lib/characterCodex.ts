import { generateTalentAbilities, type TalentAbilities } from '../../../shared/gameData';
import { media } from './media';

export type CodexStoryId = 'jiang-yi-policy' | 'jiang-yi-first-war' | 'wei-ying-court-record' | 'wei-ying-wind-sickness' | 'li-zhongge-ruined-temple' | 'li-zhongge-resist-fields' | 'bai-jingyi-cold-rain' | 'bai-jingyi-tianwu';

export interface CodexStoryDefinition {
  id: CodexStoryId;
  label: string;
  condition: string;
  statusText: string;
  content: string;
}

export interface SpiritDefinition {
  id: string;
  name: string;
  biography: string;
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
  /** 全部人物篇完成後可供帳號永久取得，並在每份存檔僅能召喚一次的靈蘊朝臣。 */
  spirit: SpiritDefinition;
}

export const JIANG_YI_CODEX: CharacterCodexEntry = {
  id: 't-jiang-yi',
  talentId: 't-jiang-yi',
  name: '江逸',
  factionId: 'xiao',
  factionName: '蕭氏大祁',
  portraitUrl: media('jiangyi-character-01_4295c9ce.jpg'),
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
  spirit: {
    id: 'spirit-guan-zhong',
    name: '管仲',
    biography: '管仲，名夷吾，春秋齊國名相。經鮑叔牙薦舉後輔佐齊桓公，推動通貨積財、富國強兵，使齊國九合諸侯而成霸業；其治術重民生、秩序與權衡，後世常以其為經世相才之典範。',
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
  portraitUrl: media('wei-ying-character-02_1f3e9e42.jpg'),
  birthYear: 1364,
  attributes: ['神', '法', '兵'],
  strategy: 5,
  biography: '魏英，出生於翼州，曾任尹朝邊軍上將，後選擇與故交丹陽太守安顯和共同起兵，是丹陽安氏的核心骨幹人物，期間利用與蒼狼部的戰爭經驗訓練了重裝騎兵，使丹陽安氏得以維持長達五十年的霸權',
  abilities: generateTalentAbilities(['神', '法', '兵'], 5),
  spirit: {
    id: 'spirit-wu-qi',
    name: '吳起',
    biography: '吳起，戰國初期名將、兵學家與改革者。其一生先後事魯、魏、楚，善於治軍與用兵；在楚國整飭法令、裁汰冗官、削減世卿世祿，以所得資源強化軍備。改革雖令楚國一度強盛，也因觸及權貴而招致劇烈反彈。',
  },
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
  portraitUrl: media('li-zhongge-character-03_c5921636.jpg'),
  birthYear: 1399,
  attributes: ['神', '法', '儒'],
  strategy: 5,
  biography: '李重葛，世族公子出身，原為丹陽安氏上將軍魏英之門生，然而李重葛無力於安氏朝堂日漸迂腐，被蕭芸霽的意紙求賢令驅使，決意奔赴祁國；期間，李重葛訂立了祁法三十六章，以法家之術使大祁國力劇增，此後人常說「祁之商君，後人亦往之」',
  abilities: generateTalentAbilities(['神', '法', '儒'], 5),
  spirit: {
    id: 'spirit-shang-yang',
    name: '衛鞅',
    biography: '衛鞅，後世多稱商鞅，原為衛國公孫氏。入秦後受秦孝公任用，主張變法強國，推行軍功爵制、連坐、縣制、度量衡與田制等改革，受封於商，號商君。其法治與富強之術深刻改變秦國，也使他身陷舊貴族的怨望之中。',
  },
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

export const BAI_JINGYI_CODEX: CharacterCodexEntry = {
  id: 't-bai-jing-yi',
  talentId: 't-bai-jing-yi',
  name: '白靜伊',
  factionId: 'an',
  factionName: '安氏丹陽',
  portraitUrl: media('bai-jingyi-character-04_f93a9925.jpg'),
  birthYear: 1415,
  attributes: ['神', '法', '兵'],
  strategy: 5,
  biography: '白靜伊，丹陽女官，出身將門白氏之後，自幼隨父親白榮典爭戰；其聰穎且果斷，主導了騎兵與步卒的混和作戰，在接替父親將位後多次率軍擊潰大祁與殷氏，獲封昭夜君；然歷史詭譎，在面臨猜忌與大祁發起的統一戰爭後，白靜伊遭受猜疑，選擇歸降於大祁。',
  abilities: generateTalentAbilities(['神', '法', '兵'], 5),
  spirit: {
    id: 'spirit-princess-pingyang',
    name: '平陽公主',
    biography: '平陽公主，唐高祖李淵第三女。唐初義兵將起時，她散家資、招引亡命，聯合諸部而成軍，時人稱為「娘子軍」；其後以軍功受封。史書記其身後特加軍樂與儀仗，諡昭，表彰其佐命之功。',
  },
  stories: [
    {
      id: 'bai-jingyi-cold-rain',
      label: '丹陽府，寒雨',
      condition: '以安氏丹陽任命白靜伊，並完成一次對蕭氏大祁的出使示好。',
      statusText: '待解鎖',
      content: `藥草香壓不住濃重的血腥味。
巷口救回來的那個少年，衣角繡著極隱晦的暗金龍紋。送他進來的人傷重不治，臨死前只死死抓著我的袖口，含糊喊著「殿下」。
我替他拔箭時，他疼得全身發抖，卻一聲不吭，只是那雙清亮的眼睛直勾勾盯著我。那是儲君蕭恩開——年少初始丹陽，便遭世族暗殺。

「為何救我？」他聲音啞得厲害。

我將熬好的麻沸散遞過去，淡然道：「我是醫者，只看生死，不看身分。今日若死在這裡的是刺客，我也一樣救。」
他接過藥碗，眼裡的防備漸漸褪去，反而露出一絲微弱的笑意：「若孤今日活下來，來日定讓這丹陽乃至大祁，再無無辜罹難之人。」

雨水順著凝香閣的瓦簷滴落。而我，終究走上了與這座城、與這個帝國截然相反的路。`,
    },
    {
      id: 'bai-jingyi-tianwu',
      label: '天武',
      condition: '以安氏丹陽任命白靜伊，攻打蕭氏大祁並實際佔領天武城。',
      statusText: '待解鎖',
      content: `煙硝瀰漫的天武城外，安氏的大旗在狂風中獵獵作響。
白靜伊一身暗銀鐵甲，勒緊馬韁，凝視著前方早已破爛不堪的祁軍城樓。安氏軍隊的火炮已轟炸了三天三夜，天武城的糧道早被切斷，城內彈盡糧絕，幾乎是一座死城。

「將軍，城門已破，祁軍殘部退守主幹道。」副將策馬上前，臉上帶著勝利的狂喜，「只要一輪衝鋒，天武城便是我們的了！」

白靜伊沒有說話。她按著劍柄踏入城門，看到的卻不是預想中放棄抵抗的潰兵。
街道兩旁，盡是衣衫破爛的祁國百姓與殘存士兵。沒有人求饒，甚至連受傷的婦孺都手握木棍與鐵鍁，用極其冷冽、冰冷的眼神死死盯著踏入城內的安氏鐵騎。老兵用斷刀支撐著身體站起來，擋在糧倉前，嘴角流血卻露出一絲嘲諷的笑。

「白將軍……他們為什麼不投降？」副將被那種鋪天蓋地的敵意逼得心驚，忍不住低聲問。

白靜伊駐馬立於廢墟中央，胸口彷彿被重錘擊中。她想起了當年在丹陽救下的蕭恩開，想起了祁人骨子裡那種由「六司」與「變法」鑄就的韌性——這個政權或許會遭遇潰敗，但它的百姓早已不再是任人宰割的羔羊。

「因為他們根本沒打算活著回去。」白靜伊閉上眼，緩緩抽出了腰間的長刀，聲音低沉得可怕，「安氏能攻下天武的土石……卻永遠踏不碎祁人。」`,
    },
  ],
};

export const CHARACTER_CODEX_ENTRIES: CharacterCodexEntry[] = [JIANG_YI_CODEX, WEI_YING_CODEX, LI_ZHONGGE_CODEX, BAI_JINGYI_CODEX];

export function getCodexEntry(entryId: string): CharacterCodexEntry | undefined {
  return CHARACTER_CODEX_ENTRIES.find((entry) => entry.id === entryId);
}

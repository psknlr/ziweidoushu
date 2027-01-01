/**
 * The old books on reading a year that ZiXi points its readers to: seventeen on yearly forecasting, and two more that
 * quotations are taken from. Each says what the book is, where a copy can be read, and how ZiXi uses it. A book is called
 * quoted only if a passage of it is in ./classics.ts; the others are here to be read, with the reason why no reading
 * rests on them. Nothing of a scan or of a modern translation is copied: there is a link, and that is all.
 */
import type { Bi } from './names.js';
import type { BookId } from './classics.js';

export type SourceGroup = 'chinese' | 'western' | 'custom';
export interface Source {
  n: number;
  group: SourceGroup;
  title: Bi;
  by: Bi;
  /** what it is, and where to look in it */
  about: Bi;
  /** the passages quoted from it, or none: then `why` says why not */
  book?: BookId;
  why?: Bi;
  url: string;
  /** what the page at the address is */
  page: Bi;
  /** a second thing worth reading, such as the text of a scan */
  more?: { url: string; page: Bi };
}
const WS = 'https://zh.wikisource.org/zh-hans/';
const CC = 'https://commons.wikimedia.org/wiki/';
const SCAN: Bi = { zh: '扫描本（维基共享资源）', en: 'Scan (Wikimedia Commons)' };
const TEXT: Bi = { zh: '文字本（维基文库）', en: 'Text (Chinese Wikisource)' };

export const SOURCES: Source[] = [
  { n: 1, group: 'chinese', book: 'sanming', title: { zh: '三命通会', en: 'San Ming Tong Hui 三命通会' }, by: { zh: '明，万民英；万历六年（1578）刊本', en: 'Wan Minying, Ming dynasty; printed 1578' },
    about: { zh: '八字。卷二讲大运、小运、太岁，以及岁与运怎样合看。', en: 'BaZi. Book 2 covers the ten-year and minor cycles, the year’s Tai Sui, and how the two are read together.' },
    url: `${CC}File:NCL-06589_1_%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83.pdf`, page: SCAN, more: { url: `${WS}%E4%B8%89%E5%91%BD%E9%80%9A%E6%9C%83/%E5%8D%B7%E4%BA%8C`, page: TEXT } },
  { n: 2, group: 'chinese', book: 'quanshu', title: { zh: '紫微斗数全书', en: 'Zi Wei Dou Shu Quan Shu 紫微斗数全书' }, by: { zh: '旧题陈抟撰，明潘希尹补辑；七卷本', en: 'ascribed to Chen Tuan, supplemented by Pan Xiyin, Ming dynasty; seven books' },
    about: { zh: '紫微斗数。讲大限、小限怎样安，以及二限与太岁怎样合看。', en: 'Zi Wei Dou Shu: how the major and minor periods are placed, and how both are read with the year.' },
    url: 'https://www.shuge.org/view/zi_wei_dou_shu_quan_shu/', page: { zh: '书格，扫描本', en: 'Scan (Shuge, in Chinese)' }, more: { url: `${WS}%E7%B4%AB%E5%BE%AE%E6%96%97%E6%95%B8%E5%85%A8%E6%9B%B8/%E5%85%A8%E8%A6%BD`, page: { zh: '三卷本文字（维基文库）', en: 'Three-book text (Chinese Wikisource)' } } },
  { n: 3, group: 'chinese', book: 'xingxue', title: { zh: '星学大成', en: 'Xing Xue Da Cheng 星学大成' }, by: { zh: '明，万民英；四库全书本', en: 'Wan Minying, Ming dynasty; Siku Quanshu copy' },
    about: { zh: '七政四余。卷七讲洞微小限：从命宫起，每过一次生日移一宫。紫析不排洞微小限，只引其中与西方小限相同的一句。', en: 'Chinese star astrology. Book 7 gives the Dongwei minor period, which moves one palace at each birthday. ZiXi does not compute that method, and quotes only a line that matches the Western annual profection.' },
    url: `${CC}File:CADAL06054195_%E6%98%9F%E5%AD%B8%E5%A4%A7%E6%88%90%C2%B7%E5%8D%B7%E5%85%AD~%E5%8D%B7%E4%B8%83.djvu`, page: SCAN, more: { url: `${WS}%E6%98%9F%E5%AD%B8%E5%A4%A7%E6%88%90_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B707`, page: TEXT } },
  { n: 4, group: 'chinese', book: 'suyuan', title: { zh: '星命溯源', en: 'Xing Ming Su Yuan 星命溯源' }, by: { zh: '撰者不详；四库全书本', en: 'author unknown; Siku Quanshu copy' },
    about: { zh: '七政四余。卷四有郑希诚的观星要诀。讲流年的部分紫析不作推算，只引其中谈读法的一句。', en: 'Chinese star astrology. Book 4 holds Zheng Xicheng’s guide. ZiXi does not compute its annual stars, and quotes only a line on how to read.' },
    url: `${CC}Category:%E6%98%9F%E5%91%BD%E6%BA%AF%E6%BA%90`, page: SCAN, more: { url: `${WS}%E6%98%9F%E5%91%BD%E6%BA%AF%E6%BA%90_(%E5%9B%9B%E5%BA%AB%E5%85%A8%E6%9B%B8%E6%9C%AC)/%E5%8D%B74`, page: TEXT } },
  { n: 5, group: 'chinese', book: 'yuanhai', title: { zh: '渊海子平', en: 'Yuan Hai Zi Ping 渊海子平' }, by: { zh: '旧题宋徐升编；民国文明书局评注本', en: 'ascribed to Xu Sheng, Song dynasty; annotated edition of the 1920s' },
    about: { zh: '八字。卷一讲怎样起大运：从出生日数到节气，三日折一年。', en: 'BaZi. Book 1 explains how a ten-year cycle begins: count the days from birth to a solar term, three days to a year.' },
    url: `${CC}File:NLC416-15jh007754-99036_%E6%B7%B5%E6%B5%B7%E5%AD%90%E5%B9%B3_%E5%AD%90%E5%B9%B3%E7%9C%9F%E8%A9%AE.pdf`, page: SCAN, more: { url: `${WS}%E6%B7%B5%E6%B5%B7%E5%AD%90%E5%B9%B3`, page: TEXT } },
  { n: 6, group: 'chinese', book: 'zhenquan', title: { zh: '子平真诠', en: 'Zi Ping Zhen Quan 子平真诠' }, by: { zh: '清，沈孝瞻', en: 'Shen Xiaozhan, Qing dynasty' },
    about: { zh: '八字。“论行运”一章讲新的大运怎样成就或改变命局。', en: 'BaZi. The chapter on cycles shows how a new one can complete or change the pattern of a chart.' },
    url: `${CC}File:NLC416-11jh010455-35296_%E5%AD%90%E5%B9%B3%E7%9C%9F%E8%A9%AE.pdf`, page: SCAN },
  { n: 7, group: 'chinese', book: 'wuxing', title: { zh: '五行精纪', en: 'Wu Xing Jing Ji 五行精纪' }, by: { zh: '宋，廖中辑；清钞本', en: 'compiled by Liao Zhong, Song dynasty; Qing manuscript' },
    about: { zh: '早期命书的汇编。末两卷讲大运、太岁与岁运。', en: 'A collection of earlier books on birth charts. Its last two books cover the cycles and the year.' },
    url: `${CC}File:NCL-06584_%E4%BA%94%E8%A1%8C%E7%B2%BE%E7%B4%80.pdf`, page: SCAN, more: { url: `${WS}%E4%BA%94%E8%A1%8C%E7%B2%BE%E7%B4%80`, page: TEXT } },
  { n: 8, group: 'chinese', title: { zh: '增删卜易', en: 'Zeng Shan Bu Yi 增删卜易' }, by: { zh: '清，野鹤老人传，李文辉增删', en: 'handed down by Yehe Laoren, revised by Li Wenhui, Qing dynasty' },
    about: { zh: '六爻占卜，记有许多占流年的例子。', en: 'Six-line divination, with many examples of questions about the coming year.' },
    why: { zh: '要先起卦才能断，紫析的新年解读不起卦，所以只列出，不引用。', en: 'It answers from a hexagram that has to be cast. ZiXi’s New Year readings cast none, so it is listed and not quoted.' },
    url: `${CC}File:GGZBCK416_%E5%A2%97%E5%88%AA%E5%8D%9C%E6%98%93_%E5%8D%9C%E7%AD%AE%E6%AD%A3%E5%AE%97.pdf`, page: SCAN },
  { n: 9, group: 'western', book: 'tetrabiblos', title: { zh: '占星四书', en: 'Tetrabiblos' }, by: { zh: '托勒密，公元二世纪；阿什曼德英译', en: 'Claudius Ptolemy, second century; translated by J. M. Ashmand' },
    about: { zh: '卷四第十章讲怎样按出生后的年数推进星座，找出年主星。', en: 'Book IV, chapter 10 counts the years since birth, one sign a year, to find the lord of the year.' },
    url: 'https://www.gutenberg.org/ebooks/70850', page: { zh: '古腾堡计划', en: 'Project Gutenberg' } },
  { n: 10, group: 'western', book: 'valens', title: { zh: '选集', en: 'Anthologies' }, by: { zh: '瓦伦斯，公元二世纪', en: 'Vettius Valens, second century' },
    about: { zh: '卷四第十一章用实例讲小限。紫析的引文译自 1908 年的希腊文本；现代英译受版权保护，只给链接，不引用。', en: 'Book IV, section 11 works through an annual profection. ZiXi translates from the Greek text of 1908; the modern English translation is in copyright, so it is linked and not quoted.' },
    url: `${CC}File:Vettii_Valentis_Anthologiarum_libri.pdf`, page: { zh: '希腊文扫描本（维基共享资源）', en: 'Greek text, scan (Wikimedia Commons)' }, more: { url: 'https://www.skyscript.co.uk/valens_janegca.html', page: { zh: '现代英译（Skyscript）', en: 'Modern English translation (Skyscript)' } } },
  { n: 11, group: 'western', book: 'firmicus', title: { zh: '数学', en: 'Mathesis' }, by: { zh: '菲尔米库斯，公元四世纪；1897 年拉丁文校订本', en: 'Julius Firmicus Maternus, fourth century; Latin edition of 1897' },
    about: { zh: '卷二第二十七章从上升点起算每一年，正是紫析所用的算法。', en: 'Book II, chapter 27 counts the years from the Ascendant, which is the method ZiXi uses.' },
    url: 'https://archive.org/details/matheseoslibrivi01firmuoft', page: { zh: '扫描本（互联网档案馆）', en: 'Scan (Internet Archive)' } },
  { n: 12, group: 'western', title: { zh: '论本命回归', en: 'De revolutionibus nativitatum' }, by: { zh: '阿布·马沙尔，九世纪；十五世纪拉丁文抄本', en: 'Abū Maʿshar, ninth century; Latin manuscript of the fifteenth' },
    about: { zh: '讲太阳回归盘，即每年生日前后另排的一张盘。抄本第 1 至 34 叶。', en: 'On solar returns, the chart drawn each year around the birthday. Folios 1 to 34 of the manuscript.' },
    why: { zh: '紫析不排太阳回归盘；手写的抄本也无法可靠地逐字核对，所以只列出。', en: 'ZiXi draws no solar return chart, and a handwritten copy cannot be checked word for word with confidence, so it is listed only.' },
    url: 'https://www.mmmonk.be/en/manuscripts/astrologische-en-geografische-tractaten-in-het-latijn-albumasar-abraham-avenezra-pseudo-aethicus-ister-haly-abenragel-e-a-manuscript-3?viewer=open-sea-dragon', page: { zh: '根特大学图书馆抄本', en: 'Manuscript, Ghent University Library' } },
  { n: 13, group: 'western', book: 'lilly', title: { zh: '基督教占星学', en: 'Christian Astrology' }, by: { zh: '威廉·利利，1647 年，伦敦', en: 'William Lilly, London, 1647' },
    about: { zh: '卷三第 715 页起讲小限，734 页讲太阳回归，741 页讲行运。紫析引用小限与行运；太阳回归盘不排。利利自己说，单凭小限分量不大。', en: 'Book III covers annual profections from p. 715, solar returns on p. 734 and transits on p. 741. ZiXi quotes the first and the last, and draws no return chart. Lilly himself says that profections alone carry little weight.' },
    url: 'https://wellcomecollection.org/works/s7z7c46y', page: { zh: '扫描本（惠康收藏馆）', en: 'Scan (Wellcome Collection)' } },
  { n: 14, group: 'western', title: { zh: '高卢占星学', en: 'Astrologia Gallica' }, by: { zh: '莫兰，1661 年，拉丁文', en: 'Jean-Baptiste Morin, 1661, in Latin' },
    about: { zh: '第二十三卷讲太阳回归，第二十四卷讲推运与行运。', en: 'Book XXIII treats solar returns, book XXIV progressions and transits.' },
    why: { zh: '图书馆的网站不让紫析自动打开，没有核对过原文，所以只列出。请在自己的浏览器里打开。', en: 'The library’s site did not let ZiXi’s check open it, so no line has been compared and it is listed only. Please open it in your own browser.' },
    url: 'https://www.e-rara.ch/zut/content/structure/606969', page: { zh: '扫描本（苏黎世联邦理工学院图书馆）', en: 'Scan (ETH Library Zurich)' } },
  { n: 15, group: 'custom', title: { zh: '田家五行', en: 'Tian Jia Wu Xing 田家五行' }, by: { zh: '娄元礼；明末刊本', en: 'Lou Yuanli; printed in the late Ming' },
    about: { zh: '农家占候。正月一类，由元旦、立春的晴雨看一年收成。', en: 'Farmers’ weather lore. The part on the first month reads the harvest from the sun and rain of New Year’s Day and the Start of Spring.' },
    why: { zh: '说的是收成与天气，不是某个人的一年。', en: 'It is about harvests and weather, and not about one person’s year.' },
    url: `${CC}File:NCL-05856-0002_%E7%94%B0%E5%AE%B6%E4%BA%94%E8%A1%8C.pdf`, page: SCAN },
  { n: 16, group: 'custom', title: { zh: '钦定协纪辨方书', en: 'Xie Ji Bian Fang Shu 协纪辨方书' }, by: { zh: '清，允禄等奉敕撰', en: 'compiled by imperial order, Qing dynasty' },
    about: { zh: '择日与方位。卷三解释太岁、岁破、大耗各在什么方位。', en: 'On choosing days and directions. Book 3 explains where Tai Sui, Sui Po and Da Hao stand each year.' },
    why: { zh: '说的是每年人人相同的方位，不看个人的出生资料。', en: 'Its directions are the same for everyone in a year, and take no account of a birth.' },
    url: `${CC}File:SSID-12152595_%E5%8D%94%E7%B4%80%E8%BE%A8%E6%96%B9%E6%9B%B8_%E5%8D%B71-3.pdf`, page: SCAN },
  { n: 17, group: 'custom', title: { zh: '占星复兴', en: 'Astrologia Restaurata' }, by: { zh: '威廉·拉姆齐，1653 年，伦敦', en: 'William Ramesey, London, 1653' },
    about: { zh: '第四卷讲世运占星：以春分时刻起盘，看一国一地的一年。', en: 'Book IV is on mundane astrology: a chart for the March equinox, read for a country or region.' },
    why: { zh: '说的是国家与地区，不是某个人。', en: 'It is about countries and regions, and not about one person.' },
    url: 'https://zodiac.stream/library/ramesey/', page: { zh: '分章阅读（Zodiac Stream；有时会要求登录）', en: 'By chapter (Zodiac Stream; it sometimes asks visitors to sign in)' } },
  { n: 18, group: 'chinese', book: 'ditiansui', title: { zh: '滴天髓', en: 'Di Tian Sui 滴天髓' }, by: { zh: '旧题刘基撰；清陈之遴辑本', en: 'ascribed to Liu Ji; Qing dynasty edition by Chen Zhilin' },
    about: { zh: '八字。“岁运论”讲大运与流年怎样合看。', en: 'BaZi. Its chapter on the year and the cycles says how the two are weighed.' }, url: `${WS}%E6%BB%B4%E5%A4%A9%E9%AB%93`, page: TEXT },
  { n: 19, group: 'chinese', book: 'shenfeng', title: { zh: '神峰通考', en: 'Shen Feng Tong Kao 神峰通考' }, by: { zh: '明，张楠', en: 'Zhang Nan, Ming dynasty' },
    about: { zh: '八字。说明什么叫伏吟、反吟。', en: 'BaZi. It explains a year that repeats or opposes the year of birth.' }, url: `${WS}%E7%A5%9E%E5%B3%B0%E9%80%9A%E8%80%83`, page: TEXT },
];
export const SOURCE_GROUP: Record<SourceGroup, Bi> = {
  chinese: { zh: '中国命书', en: 'Chinese books' }, western: { zh: '西方占星', en: 'Western books' }, custom: { zh: '岁时与世运：不关个人', en: 'New Year customs and whole regions: not about one person' },
};

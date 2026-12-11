/**
 * 产品名称与出品方(界面、标题、导出文件统一从这里取)。
 * 技术标识不随改名变化:包名 / Bundle ID `com.ziwei.workbench`、`ziwei.*` 本地存储键、
 * 备份文件格式标识 —— 这样旧版(「紫微斗数工作台」)可直接覆盖升级,档案与对话全部保留。
 */
export const APP_NAME = '紫析';
export const APP_TAGLINE = '紫微斗数 · 八字 · 星座';
/** 口号:对话页首屏、英文界面的页头、邀请好友的分享图 */
export const APP_SLOGAN = { zh: '知己，悦活', en: 'Know Yourself. Live Happily.' } as const;
export const APP_PUBLISHER = '医哲未来人工智能研究院(IMPF-AI)';
/** 出品方的短写:启动画面底部 */
export const APP_PUBLISHER_SHORT = '医哲未来人工智能研究院 · IMPF-AI';

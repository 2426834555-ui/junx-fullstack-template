/**
 * 品牌配置（单一真相源）
 *
 * 改系统名称/Logo/标语只改这里，登录页、工作台、浏览器标题统一读取。
 * 客户交付时替换本文件即可，不用满项目搜文案。
 */
export const BRAND = {
  /** 系统全称，显示在登录页与工作台顶部 */
  name: '全栈工作台',
  /** 英文/副标题，用于品牌区的视觉层次 */
  nameEn: 'FULLSTACK WORKSPACE',
  /** 一句话标语 */
  slogan: '一个框架，两种发布',
  /** 登录页品牌区的特性点（图标用 Semi Icons 名，见 LoginPage） */
  features: [
    { key: 'deploy', title: '双形态发布', desc: '妙搭体验版与客户服务器，一份代码全覆盖' },
    { key: 'auth', title: '企业级权限', desc: '人员、角色、组织，按权限精准控制入口' },
    { key: 'data', title: '开箱即用', desc: '表格与图表底座就绪，专注你的业务' },
  ],
};

/** 运行时同步浏览器标签标题 */
export function applyBrandTitle(): void {
  if (typeof document !== 'undefined') {
    document.title = BRAND.name;
  }
}

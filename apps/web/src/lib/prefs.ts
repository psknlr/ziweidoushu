/** 轻量偏好设置(本机 localStorage,随数据备份导出):排盘流派 */
import { PRESETS } from '@ziwei/core';

const PRESET_KEY = 'ziwei.preset.v1';
export const DEFAULT_PRESET = 'wenmo-zhongzhou';

export function loadPreset(): string {
  try {
    const v = localStorage.getItem(PRESET_KEY);
    return v && v in PRESETS ? v : DEFAULT_PRESET;
  } catch {
    return DEFAULT_PRESET;
  }
}

export function savePreset(preset: string): void {
  try {
    localStorage.setItem(PRESET_KEY, preset);
  } catch {
    /* 存储不可用时仅本次会话生效 */
  }
}

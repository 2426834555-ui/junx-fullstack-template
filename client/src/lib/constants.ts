/** 当前登录的师傅（Demo 不做登录，先写死） */
export const CURRENT_USER = {
  name: '王师傅',
  role: '售后维修工程师',
  region: '宁波大区',
};

/** 按住录音的最短时长，低于这个值算误触 */
export const MIN_HOLD_MS = 250;

/** 单次按住录音上限（对齐微信 60s） */
export const MAX_RECORD_SECONDS = 60;

/** 剩余多少秒开始倒计时提示（对齐微信末段提示） */
export const RECORD_COUNTDOWN_FROM = 10;

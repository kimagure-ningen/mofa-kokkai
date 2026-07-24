/**
 * Server Action の戻り値の共通型。
 * actions.ts は "use server" ファイルのため async 関数以外を export できず、
 * 定数・型はこのファイルに分離している。
 */
export interface ActionState {
  ok: boolean;
  message?: string;
}

export const initialActionState: ActionState = { ok: true };

/**
 * ログイン Server Action の状態型。
 * actions.ts は "use server" ファイルのため async 関数以外を export できず分離。
 */
export interface LoginState {
  ok: boolean;
  message?: string;
}

export const initialLoginState: LoginState = { ok: true };

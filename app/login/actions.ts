"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  generateAuthToken,
  verifySitePassword,
} from "@/lib/auth";

import type { LoginState } from "./login-state";


/**
 * ログインフォームの server action。
 * パスワード一致 → Cookie にトークンを設定し、遷移元 (from) または / にリダイレクト。
 * 不一致 → エラーメッセージ付きの state を返す。
 */
export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const password = String(formData.get("password") ?? "");
  const from = String(formData.get("from") ?? "");

  if (!password || !verifySitePassword(password)) {
    return { ok: false, message: "パスワードが違います。" };
  }

  const token = await generateAuthToken();
  if (!token) {
    // SITE_PASSWORD が未設定のケース（サーバー設定不備）。
    return {
      ok: false,
      message: "サーバー側の設定に問題があります（SITE_PASSWORD 未設定）。",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE,
  });

  const dest = from && from.startsWith("/") ? from : "/";
  redirect(dest);
}

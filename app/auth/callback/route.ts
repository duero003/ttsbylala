import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { profileFieldsFromUser } from "@/lib/supabase/profile";
import { getStore } from "@/lib/store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error");
  const nextParam = url.searchParams.get("next") ?? "/";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/masuk?error=${encodeURIComponent(oauthError)}`, url.origin),
    );
  }
  if (!code) {
    return NextResponse.redirect(
      new URL(
        `/masuk?error=${encodeURIComponent("Login dibatalkan atau kode tidak ditemukan.")}`,
        url.origin,
      ),
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      new URL(
        `/masuk?error=${encodeURIComponent("Login belum dikonfigurasi.")}`,
        url.origin,
      ),
    );
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    console.error("[auth] exchange failed", error);
    return NextResponse.redirect(
      new URL(
        `/masuk?error=${encodeURIComponent("Login gagal. Silakan coba lagi.")}`,
        url.origin,
      ),
    );
  }

  try {
    const store = await getStore();
    const fields = profileFieldsFromUser(data.user);
    await store.upsertProfile({
      id: data.user.id,
      displayName: fields.displayName,
      avatarUrl: fields.avatarUrl,
      email: fields.email,
    });
  } catch (profileError) {
    console.error("[auth] profile creation failed", profileError);
  }

  return NextResponse.redirect(new URL(next, url.origin));
}

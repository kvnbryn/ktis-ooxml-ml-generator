import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSessionToken, getSessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      name?: string;
      nimOrNip?: string;
      email?: string;
      password?: string;
    };

    const name = (body.name ?? "").trim();
    const nimOrNip = (body.nimOrNip ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!name || !nimOrNip || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Nama, NIM, email, dan kata sandi (min. 6 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { nimOrNip }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Email atau NIM sudah terdaftar." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        nimOrNip,
        email,
        passwordHash,
        role: UserRole.MAHASISWA,
      },
      select: { id: true, name: true, nimOrNip: true, email: true, role: true },
    });

    const token = createSessionToken({ userId: user.id, role: user.role });
    const res = NextResponse.json({ user }, { status: 201 });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));
    return res;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Gagal mendaftarkan akun." }, { status: 500 });
  }
}

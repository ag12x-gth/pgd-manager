import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { NextAuthConfig } from "next-auth";

const config: NextAuthConfig = {
    providers: [
        // Microsoft Entra ID will be added when credentials are provided.
        // For now, Credentials provider for local development.
        CredentialsProvider({
            name: "Credenciais",
            credentials: {
                email: { label: "E-mail", type: "email", placeholder: "servidor@gov.br" },
                password: { label: "Senha", type: "password" },
            },
            async authorize(credentials) {
                // MVP: accept any valid-looking email for dev purposes.
                // TODO: Replace with real DB lookup + bcrypt comparison.
                if (!credentials?.email || !credentials?.password) return null;

                const email = credentials.email as string;
                const password = credentials.password as string;

                if (password.length < 4) return null;

                // Return a user object (role defaults to PARTICIPANTE)
                return {
                    id: "00000000-0000-4000-8000-000000000001",
                    name: "Servidor de Teste",
                    email: email,
                    role: "ADMIN", // Dev mode: admin by default
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.role = (user as { role?: string }).role || "PARTICIPANTE";
                token.id = user.id;
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                (session.user as { role?: string }).role = token.role as string;
                (session.user as { id?: string }).id = token.id as string;
            }
            return session;
        },
    },
    pages: {
        signIn: "/login",
    },
    session: {
        strategy: "jwt",
    },
};

export const { handlers, signIn, signOut, auth } = NextAuth(config);

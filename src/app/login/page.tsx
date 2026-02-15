"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Shield } from "lucide-react";

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const result = await signIn("credentials", {
                email,
                password,
                redirect: false,
            });

            if (result?.error) {
                setError("E-mail ou senha inválidos.");
            } else {
                router.push("/dashboard");
            }
        } catch {
            setError("Erro ao realizar login. Tente novamente.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-900 px-4">
            <Card className="w-full max-w-md border-zinc-700 bg-zinc-900/80 backdrop-blur-sm">
                <CardHeader className="text-center space-y-4">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-600/20 border border-emerald-500/30">
                        <Shield className="h-7 w-7 text-emerald-400" />
                    </div>
                    <div>
                        <CardTitle className="text-2xl font-bold text-zinc-100">
                            PGD Manager
                        </CardTitle>
                        <CardDescription className="text-zinc-400 mt-1">
                            Programa de Gestão e Desempenho
                        </CardDescription>
                    </div>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="email" className="text-zinc-300">
                                E-mail institucional
                            </Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="servidor@gov.br"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                className="bg-zinc-800 border-zinc-600 text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password" className="text-zinc-300">
                                Senha
                            </Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                className="bg-zinc-800 border-zinc-600 text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500"
                            />
                        </div>

                        {error && (
                            <p className="text-sm text-red-400 text-center">{error}</p>
                        )}

                        <Button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                            {loading ? "Autenticando..." : "Entrar"}
                        </Button>
                    </form>

                    <div className="mt-6 text-center">
                        <p className="text-xs text-zinc-500">
                            Decreto nº 11.072/2022 · IN 24/2023 · IN 52/2023
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

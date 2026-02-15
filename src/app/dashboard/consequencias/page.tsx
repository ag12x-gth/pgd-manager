"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { resolverConsequencia } from "./actions";
import { toast } from "sonner";

const fluxoConsequencias = [
    { etapa: 1, titulo: "Plano de Melhoria", descricao: "Registro obrigatório no TCR para recuperar o desempenho.", artigo: "Art. 3º, IN 52/2023", severity: "warning" },
    { etapa: 2, titulo: "Compensação de Horas", descricao: "A carga horária correspondente à meta não entregue vira 'dívida' para o mês seguinte.", artigo: "Art. 4º, IN 52/2023", severity: "warning" },
    { etapa: 3, titulo: "Desconto em Folha", descricao: "Se não compensar ou não justificar, o valor é descontado do salário.", artigo: "Art. 6º, IN 52/2023", severity: "danger" },
    { etapa: 4, titulo: "Processo Disciplinar / Desligamento", descricao: "Reincidência ou má-fé pode ensejar PAD e desligamento do PGD.", artigo: "Art. 7º, IN 52/2023", severity: "danger" },
];

type Consequencia = {
    id: string;
    tipo: string;
    descricao: string;
    status: string;
    prazoResolucao: string | null;
    resolvidoEm: string | null;
    createdAt: string;
    participanteNome: string;
    avaliacaoNota: string;
};

export default function ConsequenciasPage() {
    const [consequencias, setConsequencias] = useState<Consequencia[]>([]);

    useEffect(() => {
        async function load() {
            try {
                const res = await fetch("/api/consequencias");
                if (res.ok) setConsequencias(await res.json());
            } catch { /* no db */ }
        }
        load();
    }, []);

    async function handleResolver(id: string) {
        const result = await resolverConsequencia(id);
        if (result.success) {
            toast.success(result.message);
            setConsequencias((prev) =>
                prev.map((c) =>
                    c.id === id ? { ...c, status: "RESOLVIDO", resolvidoEm: new Date().toISOString() } : c
                )
            );
        } else {
            toast.error(result.message);
        }
    }

    const statusColor: Record<string, string> = {
        PENDENTE: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        EM_ANDAMENTO: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        RESOLVIDO: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        CANCELADO: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
    };

    const tipoLabels: Record<string, string> = {
        PLANO_MELHORIA: "Plano de Melhoria",
        COMPENSACAO_HORAS: "Compensação de Horas",
        DESCONTO_FOLHA: "Desconto em Folha",
        DESLIGAMENTO_PGD: "Desligamento do PGD",
        PROCESSO_DISCIPLINAR: "Processo Disciplinar",
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                    Política de Consequências
                </h1>
                <p className="text-sm text-zinc-500">
                    IN 52/2023 — Fluxo escalonado de consequências por descumprimento de metas
                </p>
            </div>

            {/* Fluxo Visual */}
            <Card className="border-zinc-800 bg-zinc-900/50">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                        Fluxo de Consequências (Escalonado)
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                    {fluxoConsequencias.map((item, i) => (
                        <div key={item.etapa} className="relative">
                            {i < fluxoConsequencias.length - 1 && (
                                <div className="absolute left-[18px] top-[40px] h-full w-0.5 bg-zinc-800" />
                            )}
                            <div className="flex items-start gap-4 pb-6">
                                <div
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold relative z-10 ${item.severity === "danger"
                                            ? "bg-red-500/10 border-red-500/30 text-red-400"
                                            : "bg-amber-500/10 border-amber-500/30 text-amber-400"
                                        }`}
                                >
                                    {item.etapa}
                                </div>
                                <div className="flex-1 pt-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="font-medium text-sm text-zinc-200">{item.titulo}</p>
                                        <Badge variant="secondary" className="text-[10px] bg-zinc-800 text-zinc-500">
                                            {item.artigo}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-zinc-400 mt-1">{item.descricao}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* Registros reais */}
            {consequencias.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <AlertTriangle className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">Nenhuma consequência registrada.</p>
                        <p className="text-zinc-600 text-xs mt-1">
                            Consequências são geradas automaticamente após avaliações inadequadas.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400">Participante</TableHead>
                                <TableHead className="text-zinc-400">Tipo</TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">Nota</TableHead>
                                <TableHead className="text-zinc-400">Status</TableHead>
                                <TableHead className="text-zinc-400 text-right">Ação</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {consequencias.map((c) => (
                                <TableRow key={c.id} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">{c.participanteNome}</TableCell>
                                    <TableCell className="text-zinc-400 text-xs">{tipoLabels[c.tipo] || c.tipo}</TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        <Badge variant="secondary" className="bg-red-500/10 text-red-400 border border-red-500/20 text-[10px]">
                                            {c.avaliacaoNota?.replace("_", " ")}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className={`text-[10px] border ${statusColor[c.status] || ""}`}>
                                            {c.status}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {c.status === "PENDENTE" && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-emerald-400 hover:bg-emerald-500/10 text-xs h-7"
                                                onClick={() => handleResolver(c.id)}
                                            >
                                                <CheckCircle className="h-3.5 w-3.5 mr-1" />
                                                Resolver
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}
        </div>
    );
}

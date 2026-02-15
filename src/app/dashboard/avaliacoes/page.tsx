"use client";

import { useActionState, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { BarChart3, Plus, AlertCircle } from "lucide-react";
import { createAvaliacao, type AvaliacaoFormState } from "./actions";
import { toast } from "sonner";

const escalaAvaliacao = [
    { value: "EXCEPCIONAL", label: "Excepcional", desc: "Superou muito as expectativas", color: "bg-emerald-500", textColor: "text-emerald-400" },
    { value: "ALTO_DESEMPENHO", label: "Alto Desempenho", desc: "Superou expectativas", color: "bg-blue-500", textColor: "text-blue-400" },
    { value: "ADEQUADO", label: "Adequado", desc: "Meta atingida", color: "bg-cyan-500", textColor: "text-cyan-400" },
    { value: "INADEQUADO", label: "Inadequado", desc: "Entregou com falhas", color: "bg-amber-500", textColor: "text-amber-400" },
    { value: "NAO_EXECUTADO", label: "Não Executado", desc: "Não entregou", color: "bg-red-500", textColor: "text-red-400" },
];

type Participante = { id: string; userName: string; matricula: string };
type PTP = { id: string; participanteNome: string; planoEntregasTitulo: string };
type Avaliacao = {
    id: string;
    nota: string;
    justificativa: string | null;
    periodoInicio: string;
    periodoFim: string;
    participanteNome: string;
    createdAt: string;
};

const initialState: AvaliacaoFormState = { success: false, message: "" };

export default function AvaliacoesPage() {
    const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);
    const [participantes, setParticipantes] = useState<Participante[]>([]);
    const [ptps, setPtps] = useState<PTP[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [state, formAction, isPending] = useActionState(createAvaliacao, initialState);

    useEffect(() => {
        async function load() {
            try {
                const [aRes, partRes, ptpRes] = await Promise.all([
                    fetch("/api/avaliacoes"),
                    fetch("/api/participantes"),
                    fetch("/api/plano-trabalho"),
                ]);
                if (aRes.ok) setAvaliacoes(await aRes.json());
                if (partRes.ok) setParticipantes(await partRes.json());
                if (ptpRes.ok) setPtps(await ptpRes.json());
            } catch { /* no db */ }
        }
        load();
    }, [state.success]);

    useEffect(() => {
        if (state.message) {
            if (state.success) {
                toast.success(state.message);
                if (state.consequenciaGerada) {
                    toast.warning(state.consequenciaGerada, { duration: 8000 });
                }
                setDialogOpen(false);
            } else {
                toast.error(state.message);
            }
        }
    }, [state]);

    const notaColor: Record<string, string> = {
        EXCEPCIONAL: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        ALTO_DESEMPENHO: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        ADEQUADO: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
        INADEQUADO: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        NAO_EXECUTADO: "bg-red-500/10 text-red-400 border-red-500/20",
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">Avaliações</h1>
                    <p className="text-sm text-zinc-500">
                        Avaliação de Desempenho — Art. 21, IN 24/2023
                    </p>
                </div>
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                            <Plus className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Nova Avaliação</span>
                            <span className="sm:hidden">Nova</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-zinc-100">Registrar Avaliação</DialogTitle>
                            <DialogDescription className="text-zinc-500 text-sm">Avalie o desempenho do participante conforme Art. 21, IN 24/2023.</DialogDescription>
                        </DialogHeader>
                        <form action={formAction} className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Plano de Trabalho (PTP)</Label>
                                <Select name="planoTrabalhoId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione o PTP" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {ptps.map((p) => (
                                            <SelectItem key={p.id} value={p.id} className="text-zinc-200">
                                                {p.participanteNome} — {p.planoEntregasTitulo}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Participante</Label>
                                <Select name="participanteId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {participantes.map((p) => (
                                            <SelectItem key={p.id} value={p.id} className="text-zinc-200">
                                                {(p as Record<string, unknown>).userName as string}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Nota</Label>
                                <Select name="nota" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione a nota" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {escalaAvaliacao.map((e) => (
                                            <SelectItem key={e.value} value={e.value} className="text-zinc-200">
                                                <span className={e.textColor}>{e.label}</span> — {e.desc}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Período Início</Label>
                                    <Input name="periodoInicio" type="date" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Período Fim</Label>
                                    <Input name="periodoFim" type="date" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Justificativa</Label>
                                <Textarea
                                    name="justificativa"
                                    placeholder="Justificativa da nota..."
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100 min-h-[60px]"
                                />
                            </div>

                            {/* Warning about consequences */}
                            <Card className="border-amber-500/20 bg-amber-500/5">
                                <CardContent className="p-3 flex items-start gap-2">
                                    <AlertCircle className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
                                    <p className="text-[11px] text-zinc-400">
                                        Notas <strong className="text-amber-400">Inadequado</strong> ou{" "}
                                        <strong className="text-red-400">Não Executado</strong> geram consequências automáticas (IN 52/2023).
                                    </p>
                                </CardContent>
                            </Card>

                            <Button
                                type="submit"
                                disabled={isPending}
                                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                                {isPending ? "Registrando..." : "Registrar Avaliação"}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>

            {/* Escala de Avaliação */}
            <Card className="border-zinc-800 bg-zinc-900/50">
                <CardHeader>
                    <CardTitle className="text-sm font-semibold text-zinc-200">
                        Escala de 5 Níveis (Art. 21)
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    {escalaAvaliacao.map((item) => (
                        <div key={item.value} className="flex items-center gap-3 p-2 rounded-lg hover:bg-zinc-800/50">
                            <div className={`h-3 w-3 rounded-full ${item.color}`} />
                            <div>
                                <span className={`text-sm font-medium ${item.textColor}`}>{item.label}</span>
                                <span className="text-xs text-zinc-500 ml-2">— {item.desc}</span>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {avaliacoes.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <BarChart3 className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">Nenhuma avaliação registrada.</p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400">Participante</TableHead>
                                <TableHead className="text-zinc-400">Nota</TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">Período</TableHead>
                                <TableHead className="text-zinc-400 hidden md:table-cell">Data</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {avaliacoes.map((a) => (
                                <TableRow key={a.id} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">{a.participanteNome}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className={`text-[10px] border ${notaColor[a.nota] || ""}`}>
                                            {a.nota.replace("_", " ")}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-zinc-500 text-xs hidden sm:table-cell">
                                        {new Date(a.periodoInicio).toLocaleDateString("pt-BR")} — {new Date(a.periodoFim).toLocaleDateString("pt-BR")}
                                    </TableCell>
                                    <TableCell className="text-zinc-600 text-xs hidden md:table-cell">
                                        {new Date(a.createdAt).toLocaleDateString("pt-BR")}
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

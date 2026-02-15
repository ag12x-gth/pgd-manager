"use client";

import { useActionState, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { FileCheck, Plus, ExternalLink, Search } from "lucide-react";
import { createPlanoTrabalho, type PTPFormState } from "./actions";
import { toast } from "sonner";

type Participante = { id: string; userName: string; matricula: string };
type PEU = { id: string; titulo: string };
type PTP = {
    id: string;
    percentualDedicacao: number;
    dataInicio: string;
    dataFim: string;
    status: string;
    observacoes: string | null;
    plannerTaskIds: string[] | null;
    participanteNome: string;
    planoEntregasTitulo: string;
};

const initialState: PTPFormState = { success: false, message: "" };

export default function PlanoTrabalhoPage() {
    const [planos, setPlanos] = useState<PTP[]>([]);
    const [participantes, setParticipantes] = useState<Participante[]>([]);
    const [peus, setPeus] = useState<PEU[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [state, formAction, isPending] = useActionState(createPlanoTrabalho, initialState);

    useEffect(() => {
        async function load() {
            try {
                const [ptpRes, partRes, peuRes] = await Promise.all([
                    fetch("/api/plano-trabalho"),
                    fetch("/api/participantes"),
                    fetch("/api/plano-entregas"),
                ]);
                if (ptpRes.ok) setPlanos(await ptpRes.json());
                if (partRes.ok) setParticipantes(await partRes.json());
                if (peuRes.ok) setPeus(await peuRes.json());
            } catch { /* no db */ }
        }
        load();
    }, [state.success]);

    useEffect(() => {
        if (state.message) {
            if (state.success) {
                toast.success(state.message);
                setDialogOpen(false);
            } else {
                toast.error(state.message);
            }
        }
    }, [state]);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                        Plano de Trabalho
                    </h1>
                    <p className="text-sm text-zinc-500">
                        PTP — Plano de Trabalho do Participante (Art. 3º, IN 24/2023)
                    </p>
                </div>
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                            <Plus className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Novo PTP</span>
                            <span className="sm:hidden">Novo</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-zinc-100">Criar Plano de Trabalho</DialogTitle>
                            <DialogDescription className="text-zinc-500 text-sm">Defina o percentual de dedicação do participante às entregas da unidade.</DialogDescription>
                        </DialogHeader>
                        <form action={formAction} className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Participante</Label>
                                <Select name="participanteId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione o participante" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {participantes.map((p) => (
                                            <SelectItem key={p.id} value={p.id} className="text-zinc-200">
                                                {(p as Record<string, unknown>).userName as string} ({p.matricula})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Plano de Entregas (PEU)</Label>
                                <Select name="planoEntregasId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Vincular a um PEU" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {peus.map((p) => (
                                            <SelectItem key={p.id} value={p.id} className="text-zinc-200">
                                                {p.titulo}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Percentual de Dedicação (%)</Label>
                                <Input
                                    name="percentualDedicacao"
                                    type="number"
                                    min="1"
                                    max="100"
                                    defaultValue="100"
                                    required
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Data Início</Label>
                                    <Input name="dataInicio" type="date" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Data Fim</Label>
                                    <Input name="dataFim" type="date" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Observações</Label>
                                <Textarea
                                    name="observacoes"
                                    placeholder="Anotações extras..."
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100 min-h-[60px]"
                                />
                            </div>

                            {/* Planner Info */}
                            <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/10 flex items-start gap-2">
                                <ExternalLink className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
                                <p className="text-[11px] text-zinc-400">
                                    Ao criar, um Task será criado automaticamente no Microsoft Planner (ou mock).
                                </p>
                            </div>

                            <Button
                                type="submit"
                                disabled={isPending}
                                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                                {isPending ? "Criando plano..." : "Criar PTP"}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>

            {/* Search + Status Filter */}
            <div className="flex gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                    <Input
                        placeholder="Buscar por participante ou PEU..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10 bg-zinc-900/50 border-zinc-700 text-zinc-200 placeholder:text-zinc-600"
                    />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-[180px] bg-zinc-900/50 border-zinc-700 text-zinc-200">
                        <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-zinc-800 border-zinc-700">
                        <SelectItem value="ALL" className="text-zinc-200">Todos os Status</SelectItem>
                        <SelectItem value="RASCUNHO" className="text-zinc-200">Rascunho</SelectItem>
                        <SelectItem value="ATIVO" className="text-zinc-200">Ativo</SelectItem>
                        <SelectItem value="CONCLUIDO" className="text-zinc-200">Concluído</SelectItem>
                        <SelectItem value="CANCELADO" className="text-zinc-200">Cancelado</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {planos.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <FileCheck className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">Nenhum Plano de Trabalho criado.</p>
                        <p className="text-zinc-600 text-xs mt-1">
                            O PTP define o percentual de dedicação do servidor às entregas da unidade.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400">Participante</TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">PEU</TableHead>
                                <TableHead className="text-zinc-400">Dedicação</TableHead>
                                <TableHead className="text-zinc-400 hidden md:table-cell">Período</TableHead>
                                <TableHead className="text-zinc-400">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {planos.filter((p) => {
                                if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
                                if (!searchTerm.trim()) return true;
                                const term = searchTerm.toLowerCase();
                                return (
                                    (p.participanteNome || "").toLowerCase().includes(term) ||
                                    (p.planoEntregasTitulo || "").toLowerCase().includes(term)
                                );
                            }).map((p) => (
                                <TableRow key={p.id} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">{p.participanteNome}</TableCell>
                                    <TableCell className="text-zinc-400 text-xs hidden sm:table-cell">{p.planoEntregasTitulo}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px]">
                                            {p.percentualDedicacao}%
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-zinc-500 text-xs hidden md:table-cell">
                                        {new Date(p.dataInicio).toLocaleDateString("pt-BR")} — {new Date(p.dataFim).toLocaleDateString("pt-BR")}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className={`text-[10px] border ${p.status === "ATIVO" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" :
                                            p.status === "CONCLUIDO" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" :
                                                p.status === "CANCELADO" ? "bg-red-500/10 text-red-400 border-red-500/20" :
                                                    "bg-zinc-500/10 text-zinc-400 border-zinc-500/20"
                                            }`}>
                                            {p.status}
                                        </Badge>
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

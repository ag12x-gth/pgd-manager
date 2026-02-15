"use client";

import { useActionState, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { Users, Plus, AlertCircle } from "lucide-react";
import { createParticipante, type ParticipanteFormState } from "./actions";
import { toast } from "sonner";

type Unidade = { id: string; nome: string; sigla: string };

const tiposVinculo = [
    { value: "EFETIVO", label: "Efetivo" },
    { value: "COMISSIONADO", label: "Comissionado" },
    { value: "EMPREGADO_PUBLICO", label: "Empregado Público" },
    { value: "TEMPORARIO", label: "Temporário (Lei 8.745)" },
    { value: "ESTAGIARIO", label: "Estagiário (Lei 11.788)" },
];

const modalidades = [
    { value: "PRESENCIAL", label: "Presencial" },
    { value: "TELETRABALHO_PARCIAL", label: "Teletrabalho Parcial" },
    { value: "TELETRABALHO_INTEGRAL", label: "Teletrabalho Integral" },
];

const initialState: ParticipanteFormState = { success: false, message: "" };

export default function ParticipantesPage() {
    const [participantes, setParticipantes] = useState<Record<string, unknown>[]>([]);
    const [unidades, setUnidades] = useState<Unidade[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [state, formAction, isPending] = useActionState(createParticipante, initialState);

    useEffect(() => {
        async function load() {
            try {
                const [pRes, uRes] = await Promise.all([
                    fetch("/api/participantes"),
                    fetch("/api/unidades"),
                ]);
                if (pRes.ok) setParticipantes(await pRes.json());
                if (uRes.ok) setUnidades(await uRes.json());
            } catch { /* DB not available */ }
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
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">Participantes</h1>
                    <p className="text-sm text-zinc-500">Servidores e agentes públicos no PGD</p>
                </div>
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                            <Plus className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Novo Participante</span>
                            <span className="sm:hidden">Novo</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-zinc-100">Cadastrar Participante</DialogTitle>
                            <DialogDescription className="text-zinc-500 text-sm">Registre um servidor ou agente público no PGD.</DialogDescription>
                        </DialogHeader>
                        <form action={formAction} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Nome</Label>
                                    <Input name="nome" placeholder="Nome completo" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">E-mail</Label>
                                    <Input name="email" type="email" placeholder="servidor@gov.br" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Matrícula</Label>
                                    <Input name="matricula" placeholder="000000" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Cargo</Label>
                                    <Input name="cargo" placeholder="Analista..." className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Unidade</Label>
                                <Select name="unidadeId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {unidades.map((u) => (
                                            <SelectItem key={u.id} value={u.id} className="text-zinc-200">
                                                {u.sigla} — {u.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Tipo de Vínculo</Label>
                                    <Select name="tipoVinculo" required>
                                        <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                            <SelectValue placeholder="Selecione" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-zinc-800 border-zinc-700">
                                            {tiposVinculo.map((t) => (
                                                <SelectItem key={t.value} value={t.value} className="text-zinc-200">
                                                    {t.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Modalidade PGD</Label>
                                    <Select name="modalidadePgd" required>
                                        <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                            <SelectValue placeholder="Selecione" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-zinc-800 border-zinc-700">
                                            {modalidades.map((m) => (
                                                <SelectItem key={m.value} value={m.value} className="text-zinc-200">
                                                    {m.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">Data de Ingresso no Órgão</Label>
                                    <Input name="dataIngressoOrgao" type="date" required className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Início Estágio Probatório <span className="text-zinc-500">(se aplicável)</span>
                                    </Label>
                                    <Input name="dataInicioEstagioProbatorio" type="date" className="bg-zinc-800 border-zinc-600 text-zinc-100" />
                                </div>
                            </div>

                            {/* Vedação Warning */}
                            {state.vedacao && (
                                <Card className="border-red-500/30 bg-red-500/5">
                                    <CardContent className="p-3 flex items-start gap-2">
                                        <AlertCircle className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
                                        <div>
                                            <p className="text-xs font-semibold text-red-400">{state.vedacao.artigo}</p>
                                            <p className="text-xs text-zinc-400 mt-0.5">{state.vedacao.motivo}</p>
                                        </div>
                                    </CardContent>
                                </Card>
                            )}

                            <Button
                                type="submit"
                                disabled={isPending}
                                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                                {isPending ? "Validando vedações..." : "Cadastrar Participante"}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>

            {/* Vedações Info */}
            <Card className="border-amber-500/20 bg-amber-500/5">
                <CardContent className="p-4 flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-amber-400 mt-0.5 shrink-0" />
                    <div className="text-xs text-zinc-400 space-y-1">
                        <p className="font-medium text-amber-400">Vedações de Teletrabalho (Aplicadas Automaticamente)</p>
                        <p>• Estágio Probatório: 1º ano vedado (Art. 10 §2º, IN 24/2023)</p>
                        <p>• Movimentação: 6 meses presencial obrigatório (Art. 10 §3º)</p>
                        <p>• Exterior: Limite de 2% do total (Art. 12)</p>
                        <p>• Banco de Horas: VEDADO (Art. 18, IN 52/2023)</p>
                    </div>
                </CardContent>
            </Card>

            {participantes.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <Users className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">Nenhum participante cadastrado.</p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400">Nome</TableHead>
                                <TableHead className="text-zinc-400">Matrícula</TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">Vínculo</TableHead>
                                <TableHead className="text-zinc-400 hidden md:table-cell">Modalidade</TableHead>
                                <TableHead className="text-zinc-400 hidden lg:table-cell">Unidade</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {participantes.map((p) => (
                                <TableRow key={p.id as string} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">{p.userName as string}</TableCell>
                                    <TableCell className="text-zinc-400">{p.matricula as string}</TableCell>
                                    <TableCell className="hidden sm:table-cell">
                                        <Badge variant="secondary" className="bg-zinc-800 text-zinc-300 text-[10px]">
                                            {p.tipoVinculo as string}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell">
                                        <Badge
                                            variant="secondary"
                                            className={`text-[10px] ${(p.modalidadePgd as string) === "PRESENCIAL"
                                                ? "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                                                : (p.modalidadePgd as string) === "TELETRABALHO_PARCIAL"
                                                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                                    : "bg-purple-500/10 text-purple-400 border border-purple-500/20"
                                                }`}
                                        >
                                            {(p.modalidadePgd as string).replace("_", " ")}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-zinc-500 hidden lg:table-cell">
                                        {p.unidadeSigla as string}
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

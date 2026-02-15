"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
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
import {
    ClipboardList,
    Plus,
    ExternalLink,
    Users,
    Loader2,
    Pencil,
    Trash2,
    PackagePlus,
    ChevronDown,
    ChevronUp,
    Search,
} from "lucide-react";
import {
    createPlanoEntregas,
    updatePlanoEntregas,
    addEntrega,
    removeEntrega,
    getEntregasByPlano,
    getEntregasUnidadeSuperior,
    type PEUFormState,
} from "./actions";
import { generatePTPsForTeam } from "./generate-ptps.action";
import { toast } from "sonner";

type Unidade = { id: string; nome: string; sigla: string };
type Entrega = {
    id: string;
    titulo: string;
    descricao: string | null;
    meta: string | null;
    planoEntregasId: string;
};
type ParentEntrega = {
    id: string;
    titulo: string;
    descricao: string | null;
    meta: string | null;
    peuTitulo: string;
};
type PEU = {
    id: string;
    titulo: string;
    descricao: string | null;
    dataInicio: string;
    dataFim: string;
    status: string;
    plannerPlanId: string | null;
    unidadeId: string;
    unidadeNome: string;
    unidadeSigla: string;
};

const initialState: PEUFormState = { success: false, message: "" };

// =============================================
// Dynamic Entregas Component
// =============================================
function DynamicEntregas({
    entregas: initialEntregas,
    namePrefix,
}: {
    entregas?: { titulo: string; descricao?: string }[];
    namePrefix?: string;
}) {
    const prefix = namePrefix || "entrega";
    const [items, setItems] = useState<{ titulo: string; descricao: string }[]>(
        initialEntregas?.map((e) => ({
            titulo: e.titulo,
            descricao: e.descricao || "",
        })) || [{ titulo: "", descricao: "" }]
    );

    return (
        <div className="space-y-3">
            {items.map((item, i) => (
                <div
                    key={i}
                    className="flex gap-2 items-start bg-zinc-800/30 p-3 rounded-lg border border-zinc-700/50"
                >
                    <div className="flex-1 space-y-2">
                        <Input
                            name={`${prefix}_titulo_${i}`}
                            value={item.titulo}
                            onChange={(e) => {
                                const next = [...items];
                                next[i] = { ...next[i], titulo: e.target.value };
                                setItems(next);
                            }}
                            placeholder={`Entrega ${i + 1}: Título`}
                            className="bg-zinc-800 border-zinc-600 text-zinc-100 text-sm"
                        />
                        <Input
                            name={`${prefix}_descricao_${i}`}
                            value={item.descricao}
                            onChange={(e) => {
                                const next = [...items];
                                next[i] = { ...next[i], descricao: e.target.value };
                                setItems(next);
                            }}
                            placeholder="Descrição (opcional)"
                            className="bg-zinc-800 border-zinc-600 text-zinc-100 text-sm"
                        />
                    </div>
                    {items.length > 1 && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                                setItems(items.filter((_, j) => j !== i))
                            }
                            className="text-red-400 hover:text-red-300 hover:bg-red-500/10 mt-1"
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            ))}
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setItems([...items, { titulo: "", descricao: "" }])}
                className="w-full border-dashed border-zinc-600 text-zinc-400 hover:text-zinc-300 hover:border-zinc-500"
            >
                <Plus className="h-3 w-3 mr-1" />
                Adicionar Entrega
            </Button>
        </div>
    );
}

// =============================================
// Entregas List (for expanded row)
// =============================================
function EntregasList({
    planoId,
    parentEntregas,
}: {
    planoId: string;
    parentEntregas: ParentEntrega[];
}) {
    const [entregasList, setEntregasList] = useState<Entrega[]>([]);
    const [newTitulo, setNewTitulo] = useState("");
    const [newDescricao, setNewDescricao] = useState("");
    const [adding, setAdding] = useState(false);
    const [, startTransition] = useTransition();

    useEffect(() => {
        loadEntregas();
    }, [planoId]);

    async function loadEntregas() {
        try {
            const res = await fetch(`/api/plano-entregas/${planoId}/entregas`);
            if (res.ok) setEntregasList(await res.json());
        } catch { }
    }

    async function handleAdd() {
        if (!newTitulo.trim()) return;
        setAdding(true);
        startTransition(async () => {
            const result = await addEntrega(planoId, newTitulo, newDescricao);
            if (result.success) {
                toast.success(result.message);
                setNewTitulo("");
                setNewDescricao("");
                loadEntregas();
            } else {
                toast.error(result.message);
            }
            setAdding(false);
        });
    }

    async function handleRemove(entregaId: string) {
        startTransition(async () => {
            const result = await removeEntrega(entregaId);
            if (result.success) {
                toast.success(result.message);
                loadEntregas();
            } else {
                toast.error(result.message);
            }
        });
    }

    async function handleAddFromParent(pe: ParentEntrega) {
        setAdding(true);
        startTransition(async () => {
            const result = await addEntrega(
                planoId,
                pe.titulo,
                pe.descricao || undefined,
                pe.meta || undefined
            );
            if (result.success) {
                toast.success(`Entrega "${pe.titulo}" adicionada do PEU superior.`);
                loadEntregas();
            } else {
                toast.error(result.message);
            }
            setAdding(false);
        });
    }

    return (
        <div className="space-y-4 p-4 bg-zinc-900/80 rounded-lg border border-zinc-700/50">
            <h4 className="text-sm font-medium text-zinc-300">
                Entregas ({entregasList.length})
            </h4>

            {entregasList.length > 0 ? (
                <div className="space-y-2">
                    {entregasList.map((e) => (
                        <div
                            key={e.id}
                            className="flex items-center justify-between py-2 px-3 bg-zinc-800/50 rounded border border-zinc-700/30"
                        >
                            <div>
                                <p className="text-sm text-zinc-200">
                                    {e.titulo}
                                </p>
                                {e.descricao && (
                                    <p className="text-xs text-zinc-500">
                                        {e.descricao}
                                    </p>
                                )}
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemove(e.id)}
                                className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-7"
                            >
                                <Trash2 className="h-3 w-3" />
                            </Button>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-xs text-zinc-600">Nenhuma entrega.</p>
            )}

            {/* Add new entrega inline */}
            <div className="flex gap-2 items-end">
                <div className="flex-1 space-y-1">
                    <Input
                        value={newTitulo}
                        onChange={(e) => setNewTitulo(e.target.value)}
                        placeholder="Nova entrega..."
                        className="bg-zinc-800 border-zinc-600 text-zinc-100 text-sm h-8"
                    />
                </div>
                <Button
                    onClick={handleAdd}
                    disabled={adding || !newTitulo.trim()}
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white h-8"
                >
                    {adding ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                        <Plus className="h-3 w-3" />
                    )}
                </Button>
            </div>

            {/* Parent unit entregas */}
            {parentEntregas.length > 0 && (
                <div className="border-t border-zinc-700 pt-3 mt-3">
                    <p className="text-xs font-medium text-zinc-400 mb-2">
                        📋 Entregas da Unidade Superior
                    </p>
                    <div className="space-y-1">
                        {parentEntregas.map((pe) => (
                            <div
                                key={pe.id}
                                className="flex items-center justify-between py-1.5 px-3 bg-blue-500/5 rounded border border-blue-500/10"
                            >
                                <div>
                                    <p className="text-xs text-blue-300">
                                        {pe.titulo}
                                    </p>
                                    <p className="text-[10px] text-zinc-500">
                                        PEU: {pe.peuTitulo}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleAddFromParent(pe)}
                                    disabled={adding}
                                    className="text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 h-6 text-xs"
                                >
                                    <PackagePlus className="h-3 w-3 mr-1" />
                                    Usar
                                </Button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// =============================================
// Main Page
// =============================================
export default function PlanoEntregasPage() {
    const [planos, setPlanos] = useState<PEU[]>([]);
    const [unidades, setUnidades] = useState<Unidade[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editDialog, setEditDialog] = useState<PEU | null>(null);
    const [expandedRow, setExpandedRow] = useState<string | null>(null);
    const [parentEntregas, setParentEntregas] = useState<ParentEntrega[]>([]);
    const [generatingId, setGeneratingId] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [state, formAction, isPending] = useActionState(
        createPlanoEntregas,
        initialState
    );
    const [, startTransition] = useTransition();

    async function loadData() {
        try {
            const [pRes, uRes] = await Promise.all([
                fetch("/api/plano-entregas"),
                fetch("/api/unidades"),
            ]);
            if (pRes.ok) setPlanos(await pRes.json());
            if (uRes.ok) setUnidades(await uRes.json());
        } catch {
            /* no db */
        }
    }

    useEffect(() => {
        loadData();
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

    async function handleGeneratePTPs(peuId: string) {
        setGeneratingId(peuId);
        try {
            startTransition(async () => {
                const result = await generatePTPsForTeam(peuId);
                if (result.success) {
                    toast.success(result.message);
                    loadData();
                } else {
                    toast.error(result.message);
                }
                setGeneratingId(null);
            });
        } catch {
            toast.error("Erro inesperado ao gerar PTPs.");
            setGeneratingId(null);
        }
    }

    async function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!editDialog) return;

        const formData = new FormData(e.currentTarget);
        startTransition(async () => {
            const result = await updatePlanoEntregas(editDialog.id, formData);
            if (result.success) {
                toast.success(result.message);
                setEditDialog(null);
                loadData();
            } else {
                toast.error(result.message);
            }
        });
    }

    async function handleExpandRow(peu: PEU) {
        if (expandedRow === peu.id) {
            setExpandedRow(null);
            return;
        }
        setExpandedRow(peu.id);
        // Load parent entregas
        try {
            const pe = await getEntregasUnidadeSuperior(peu.unidadeId);
            setParentEntregas(pe);
        } catch {
            setParentEntregas([]);
        }
    }

    const statusColor: Record<string, string> = {
        RASCUNHO: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
        ATIVO: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        CONCLUIDO: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        CANCELADO: "bg-red-500/10 text-red-400 border-red-500/20",
    };

    const formatDate = (d: string) => {
        try {
            return new Date(d).toLocaleDateString("pt-BR");
        } catch {
            return d;
        }
    };

    const formatDateInput = (d: string) => {
        try {
            return new Date(d).toISOString().split("T")[0];
        } catch {
            return d;
        }
    };

    const filteredPlanos = planos.filter((p) => {
        if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
        if (!searchTerm.trim()) return true;
        const term = searchTerm.toLowerCase();
        return (
            p.titulo.toLowerCase().includes(term) ||
            p.unidadeSigla.toLowerCase().includes(term) ||
            p.unidadeNome.toLowerCase().includes(term)
        );
    });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                        Plano de Entregas
                    </h1>
                    <p className="text-sm text-zinc-500">
                        PEU — Plano de Entregas da Unidade (Art. 3º, IN 24/2023)
                    </p>
                </div>
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                            <Plus className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Novo PEU</span>
                            <span className="sm:hidden">Novo</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto max-w-lg">
                        <DialogHeader>
                            <DialogTitle className="text-zinc-100">
                                Criar Plano de Entregas
                            </DialogTitle>
                            <DialogDescription className="text-zinc-500 text-sm">Defina as macro-entregas da unidade para o período.</DialogDescription>
                        </DialogHeader>
                        <form action={formAction} className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Unidade</Label>
                                <Select name="unidadeId" required>
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue placeholder="Selecione a unidade" />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {unidades.map((u) => (
                                            <SelectItem
                                                key={u.id}
                                                value={u.id}
                                                className="text-zinc-200"
                                            >
                                                {u.sigla} — {u.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Título</Label>
                                <Input
                                    name="titulo"
                                    placeholder="PEU 2026-T1"
                                    required
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">
                                    Descrição
                                </Label>
                                <Textarea
                                    name="descricao"
                                    placeholder="Descrição das macro-entregas..."
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100 min-h-[80px]"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Data Início
                                    </Label>
                                    <Input
                                        name="dataInicio"
                                        type="date"
                                        required
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Data Fim
                                    </Label>
                                    <Input
                                        name="dataFim"
                                        type="date"
                                        required
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                </div>
                            </div>

                            {/* Dynamic Entregas */}
                            <div className="border-t border-zinc-700 pt-3">
                                <p className="text-xs font-medium text-zinc-400 mb-2">
                                    Entregas (adicione quantas quiser)
                                </p>
                                <DynamicEntregas />
                            </div>

                            <Button
                                type="submit"
                                disabled={isPending}
                                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                                {isPending
                                    ? "Criando plano..."
                                    : "Criar PEU"}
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
                        placeholder="Buscar por título ou unidade..."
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

            {/* Edit Dialog */}
            <Dialog
                open={!!editDialog}
                onOpenChange={(open) => !open && setEditDialog(null)}
            >
                <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="text-zinc-100">
                            Editar Plano de Entregas
                        </DialogTitle>
                        <DialogDescription className="text-zinc-500 text-sm">Atualize os dados do plano de entregas.</DialogDescription>
                    </DialogHeader>
                    {editDialog && (
                        <form onSubmit={handleEditSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Unidade</Label>
                                <Select
                                    name="unidadeId"
                                    defaultValue={editDialog.unidadeId}
                                    required
                                >
                                    <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-zinc-800 border-zinc-700">
                                        {unidades.map((u) => (
                                            <SelectItem
                                                key={u.id}
                                                value={u.id}
                                                className="text-zinc-200"
                                            >
                                                {u.sigla} — {u.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">Título</Label>
                                <Input
                                    name="titulo"
                                    defaultValue={editDialog.titulo}
                                    required
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-zinc-300">
                                    Descrição
                                </Label>
                                <Textarea
                                    name="descricao"
                                    defaultValue={editDialog.descricao || ""}
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100 min-h-[80px]"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Data Início
                                    </Label>
                                    <Input
                                        name="dataInicio"
                                        type="date"
                                        defaultValue={formatDateInput(
                                            editDialog.dataInicio
                                        )}
                                        required
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Data Fim
                                    </Label>
                                    <Input
                                        name="dataFim"
                                        type="date"
                                        defaultValue={formatDateInput(
                                            editDialog.dataFim
                                        )}
                                        required
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                </div>
                            </div>
                            <Button
                                type="submit"
                                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                                Salvar Alterações
                            </Button>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {filteredPlanos.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <ClipboardList className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">
                            Nenhum Plano de Entregas criado.
                        </p>
                        <p className="text-zinc-600 text-xs mt-1">
                            O PEU define as macro-entregas da sua unidade para o
                            período.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400 w-8"></TableHead>
                                <TableHead className="text-zinc-400">
                                    Título
                                </TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">
                                    Unidade
                                </TableHead>
                                <TableHead className="text-zinc-400 hidden md:table-cell">
                                    Período
                                </TableHead>
                                <TableHead className="text-zinc-400">
                                    Status
                                </TableHead>
                                <TableHead className="text-zinc-400 hidden lg:table-cell">
                                    Planner
                                </TableHead>
                                <TableHead className="text-zinc-400 text-right">
                                    Ações
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredPlanos.map((p) => (
                                <>
                                    <TableRow
                                        key={p.id}
                                        className="border-zinc-800 hover:bg-zinc-800/50 cursor-pointer"
                                        onClick={() => handleExpandRow(p)}
                                    >
                                        <TableCell className="w-8 px-2">
                                            {expandedRow === p.id ? (
                                                <ChevronUp className="h-4 w-4 text-zinc-500" />
                                            ) : (
                                                <ChevronDown className="h-4 w-4 text-zinc-500" />
                                            )}
                                        </TableCell>
                                        <TableCell className="text-zinc-200 font-medium">
                                            {p.titulo}
                                        </TableCell>
                                        <TableCell className="text-zinc-400 hidden sm:table-cell">
                                            {p.unidadeSigla}
                                        </TableCell>
                                        <TableCell className="text-zinc-500 text-xs hidden md:table-cell">
                                            {formatDate(p.dataInicio)} —{" "}
                                            {formatDate(p.dataFim)}
                                        </TableCell>
                                        <TableCell>
                                            <Badge
                                                variant="secondary"
                                                className={`text-[10px] border ${statusColor[p.status] || ""}`}
                                            >
                                                {p.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="hidden lg:table-cell">
                                            {p.plannerPlanId ? (
                                                <ExternalLink className="h-3.5 w-3.5 text-blue-400" />
                                            ) : (
                                                <span className="text-zinc-600 text-xs">
                                                    —
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div
                                                className="flex gap-1 justify-end"
                                                onClick={(e) =>
                                                    e.stopPropagation()
                                                }
                                            >
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        setEditDialog(p)
                                                    }
                                                    className="text-zinc-400 hover:text-zinc-200 h-7 w-7 p-0"
                                                    title="Editar"
                                                >
                                                    <Pencil className="h-3 w-3" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={
                                                        generatingId === p.id
                                                    }
                                                    onClick={() =>
                                                        handleGeneratePTPs(p.id)
                                                    }
                                                    className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10 hover:text-blue-300 text-xs h-7"
                                                >
                                                    {generatingId === p.id ? (
                                                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                                    ) : (
                                                        <Users className="h-3 w-3 mr-1" />
                                                    )}
                                                    <span className="hidden sm:inline">
                                                        Gerar PTPs
                                                    </span>
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                    {expandedRow === p.id && (
                                        <TableRow
                                            key={`${p.id}-expanded`}
                                            className="border-zinc-800 hover:bg-transparent"
                                        >
                                            <TableCell
                                                colSpan={7}
                                                className="p-3"
                                            >
                                                <EntregasList
                                                    planoId={p.id}
                                                    parentEntregas={
                                                        parentEntregas
                                                    }
                                                />
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}
        </div>
    );
}

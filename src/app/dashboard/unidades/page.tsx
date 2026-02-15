"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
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
    Briefcase,
    Plus,
    ChevronRight,
    ChevronDown,
    Download,
    Loader2,
    Building2,
    FolderTree,
} from "lucide-react";
import { createUnidade, syncSiorg, type UnidadeFormState } from "./actions";
import { toast } from "sonner";

type Orgao = { id: string; nome: string; sigla: string };
type Unidade = {
    id: string;
    nome: string;
    sigla: string;
    orgaoId: string;
    parentId: string | null;
    codigoSiorg: string | null;
    nivel: number;
    orgaoNome: string;
    orgaoSigla: string;
    ativo: boolean;
};

const initialState: UnidadeFormState = { success: false, message: "" };

// Build tree from flat list
function buildTree(items: Unidade[]): (Unidade & { children: Unidade[] })[] {
    const map = new Map<string, Unidade & { children: Unidade[] }>();
    const roots: (Unidade & { children: Unidade[] })[] = [];

    // Initialize all nodes
    for (const item of items) {
        map.set(item.id, { ...item, children: [] });
    }

    // Build parent-child relationships
    for (const item of items) {
        const node = map.get(item.id)!;
        if (item.parentId && map.has(item.parentId)) {
            map.get(item.parentId)!.children.push(node);
        } else {
            roots.push(node);
        }
    }

    return roots;
}

// Recursive tree node component
function TreeNode({
    node,
    expanded,
    onToggle,
}: {
    node: Unidade & { children: Unidade[] };
    expanded: Set<string>;
    onToggle: (id: string) => void;
}) {
    const isExpanded = expanded.has(node.id);
    const hasChildren = node.children.length > 0;
    const indent = (node.nivel - 1) * 24;

    return (
        <>
            <div
                className="flex items-center gap-2 py-2 px-3 hover:bg-zinc-800/50 rounded-md transition-colors group"
                style={{ paddingLeft: `${12 + indent}px` }}
            >
                {hasChildren ? (
                    <button
                        onClick={() => onToggle(node.id)}
                        className="p-0.5 rounded hover:bg-zinc-700 text-zinc-500 hover:text-zinc-300 transition-colors"
                    >
                        {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                        ) : (
                            <ChevronRight className="h-4 w-4" />
                        )}
                    </button>
                ) : (
                    <span className="w-5" />
                )}

                <Building2 className="h-4 w-4 text-zinc-600 shrink-0" />

                <span className="text-zinc-200 font-medium text-sm">
                    {node.sigla}
                </span>
                <span className="text-zinc-500 text-sm truncate">
                    — {node.nome}
                </span>

                {node.codigoSiorg && (
                    <Badge
                        variant="secondary"
                        className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[10px] ml-auto shrink-0"
                    >
                        SIORG {node.codigoSiorg}
                    </Badge>
                )}

                <Badge
                    variant="secondary"
                    className="bg-zinc-800 text-zinc-500 text-[10px] shrink-0"
                >
                    N{node.nivel}
                </Badge>
            </div>

            {isExpanded &&
                hasChildren &&
                node.children.map((child) => (
                    <TreeNode
                        key={child.id}
                        node={child as Unidade & { children: Unidade[] }}
                        expanded={expanded}
                        onToggle={onToggle}
                    />
                ))}
        </>
    );
}

export default function UnidadesPage() {
    const [unidades, setUnidades] = useState<Unidade[]>([]);
    const [orgaos, setOrgaos] = useState<Orgao[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [siorgDialogOpen, setSiorgDialogOpen] = useState(false);
    const [siorgCodigo, setSiorgCodigo] = useState("37003");
    const [siorgOrgaoId, setSiorgOrgaoId] = useState("");
    const [syncing, setSyncing] = useState(false);
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [state, formAction, isPending] = useActionState(createUnidade, initialState);
    const [, startTransition] = useTransition();

    async function loadData() {
        try {
            const [uRes, oRes] = await Promise.all([
                fetch("/api/unidades"),
                fetch("/api/orgaos"),
            ]);
            if (uRes.ok) {
                const data = await uRes.json();
                setUnidades(data);
                // Auto-expand first 2 levels
                const toExpand = new Set<string>();
                for (const u of data) {
                    if (u.nivel <= 2) toExpand.add(u.id);
                }
                setExpanded(toExpand);
            }
            if (oRes.ok) setOrgaos(await oRes.json());
        } catch {
            /* DB not available */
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

    function toggleExpand(id: string) {
        setExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    function expandAll() {
        setExpanded(new Set(unidades.map((u) => u.id)));
    }

    function collapseAll() {
        setExpanded(new Set());
    }

    async function handleSyncSiorg() {
        if (!siorgCodigo || !siorgOrgaoId) {
            toast.error("Preencha o código SIORG e selecione o órgão.");
            return;
        }
        setSyncing(true);
        try {
            startTransition(async () => {
                const result = await syncSiorg(siorgCodigo, siorgOrgaoId);
                if (result.success) {
                    toast.success(result.message);
                    setSiorgDialogOpen(false);
                    loadData();
                } else {
                    toast.error(result.message);
                }
                setSyncing(false);
            });
        } catch {
            toast.error("Erro inesperado ao sincronizar com SIORG.");
            setSyncing(false);
        }
    }

    const tree = buildTree(unidades);

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                        Unidades
                    </h1>
                    <p className="text-sm text-zinc-500">
                        Estrutura organizacional hierárquica (5+ níveis)
                    </p>
                </div>
                <div className="flex gap-2">
                    {/* Import SIORG */}
                    <Dialog open={siorgDialogOpen} onOpenChange={setSiorgDialogOpen}>
                        <DialogTrigger asChild>
                            <Button
                                variant="outline"
                                className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10 hover:text-blue-300"
                            >
                                <Download className="h-4 w-4 mr-2" />
                                <span className="hidden sm:inline">Importar SIORG</span>
                                <span className="sm:hidden">SIORG</span>
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-zinc-900 border-zinc-700">
                            <DialogHeader>
                                <DialogTitle className="text-zinc-100">
                                    Importar Estrutura do SIORG
                                </DialogTitle>
                                <DialogDescription className="text-zinc-500 text-sm">Importa a hierarquia organizacional do Governo Federal.</DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4">
                                <p className="text-sm text-zinc-400">
                                    Importa a estrutura organizacional do SIORG
                                    (Sistema de Informações Organizacionais do
                                    Governo Federal) com até 5 níveis de
                                    hierarquia.
                                </p>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Órgão Destino
                                    </Label>
                                    <Select
                                        value={siorgOrgaoId}
                                        onValueChange={setSiorgOrgaoId}
                                    >
                                        <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                            <SelectValue placeholder="Selecione o órgão" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-zinc-800 border-zinc-700">
                                            {orgaos.map((o) => (
                                                <SelectItem
                                                    key={o.id}
                                                    value={o.id}
                                                    className="text-zinc-200"
                                                >
                                                    {o.sigla} — {o.nome}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Código SIORG da Unidade Raiz
                                    </Label>
                                    <Input
                                        value={siorgCodigo}
                                        onChange={(e) =>
                                            setSiorgCodigo(e.target.value)
                                        }
                                        placeholder="37003"
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                    <p className="text-xs text-zinc-500">
                                        Ex: 37003 = SEGES (Secretaria de Gestão
                                        e Inovação)
                                    </p>
                                </div>
                                <Button
                                    onClick={handleSyncSiorg}
                                    disabled={syncing}
                                    className="w-full bg-blue-600 hover:bg-blue-500 text-white"
                                >
                                    {syncing ? (
                                        <>
                                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                            Importando...
                                        </>
                                    ) : (
                                        <>
                                            <Download className="h-4 w-4 mr-2" />
                                            Importar Estrutura
                                        </>
                                    )}
                                </Button>
                            </div>
                        </DialogContent>
                    </Dialog>

                    {/* New Unit */}
                    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogTrigger asChild>
                            <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                                <Plus className="h-4 w-4 mr-2" />
                                <span className="hidden sm:inline">
                                    Nova Unidade
                                </span>
                                <span className="sm:hidden">Nova</span>
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="bg-zinc-900 border-zinc-700">
                            <DialogHeader>
                                <DialogTitle className="text-zinc-100">
                                    Cadastrar Unidade
                                </DialogTitle>
                                <DialogDescription className="text-zinc-500 text-sm">Adicione uma nova unidade à estrutura organizacional.</DialogDescription>
                            </DialogHeader>
                            <form action={formAction} className="space-y-4">
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Órgão
                                    </Label>
                                    <Select name="orgaoId" required>
                                        <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                            <SelectValue placeholder="Selecione o órgão" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-zinc-800 border-zinc-700">
                                            {orgaos.map((o) => (
                                                <SelectItem
                                                    key={o.id}
                                                    value={o.id}
                                                    className="text-zinc-200"
                                                >
                                                    {o.sigla} — {o.nome}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-300">
                                        Unidade Pai (opcional)
                                    </Label>
                                    <Select name="parentId">
                                        <SelectTrigger className="bg-zinc-800 border-zinc-600 text-zinc-100">
                                            <SelectValue placeholder="Nenhuma (raiz)" />
                                        </SelectTrigger>
                                        <SelectContent className="bg-zinc-800 border-zinc-700 max-h-[200px]">
                                            {unidades.map((u) => (
                                                <SelectItem
                                                    key={u.id}
                                                    value={u.id}
                                                    className="text-zinc-200"
                                                >
                                                    {"—".repeat(u.nivel - 1)}{" "}
                                                    {u.sigla} — {u.nome}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="nome" className="text-zinc-300">
                                        Nome
                                    </Label>
                                    <Input
                                        id="nome"
                                        name="nome"
                                        placeholder="Coordenação-Geral de..."
                                        required
                                        className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label
                                            htmlFor="sigla"
                                            className="text-zinc-300"
                                        >
                                            Sigla
                                        </Label>
                                        <Input
                                            id="sigla"
                                            name="sigla"
                                            placeholder="CGTI"
                                            required
                                            className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-zinc-300">
                                            Código SIORG
                                        </Label>
                                        <Input
                                            name="codigoSiorg"
                                            placeholder="37003"
                                            className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                        />
                                    </div>
                                </div>
                                <Button
                                    type="submit"
                                    disabled={isPending}
                                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                                >
                                    {isPending ? "Salvando..." : "Cadastrar"}
                                </Button>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {unidades.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <Briefcase className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">
                            Nenhuma unidade cadastrada.
                        </p>
                        <p className="text-zinc-600 text-xs mt-1">
                            Use "Importar SIORG" para carregar a estrutura
                            organizacional automaticamente.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <div className="flex items-center justify-between p-3 border-b border-zinc-800">
                        <div className="flex items-center gap-2 text-zinc-400 text-sm">
                            <FolderTree className="h-4 w-4" />
                            <span>
                                {unidades.length} unidades
                            </span>
                        </div>
                        <div className="flex gap-1">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={expandAll}
                                className="text-zinc-500 hover:text-zinc-300 text-xs h-7"
                            >
                                Expandir
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={collapseAll}
                                className="text-zinc-500 hover:text-zinc-300 text-xs h-7"
                            >
                                Colapsar
                            </Button>
                        </div>
                    </div>
                    <div className="p-2">
                        {tree.map((node) => (
                            <TreeNode
                                key={node.id}
                                node={node}
                                expanded={expanded}
                                onToggle={toggleExpand}
                            />
                        ))}
                    </div>
                </Card>
            )}
        </div>
    );
}

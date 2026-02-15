"use client";

import { useEffect, useState, useTransition } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { FileSignature, CheckCircle2, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { TCRItem } from "./actions";
import { acceptTCR } from "./actions";

export default function TCRPage() {
    const [tcrs, setTcrs] = useState<TCRItem[]>([]);
    const [selectedTcr, setSelectedTcr] = useState<TCRItem | null>(null);
    const [acceptingId, setAcceptingId] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    async function loadData() {
        try {
            const res = await fetch("/api/tcr");
            if (res.ok) setTcrs(await res.json());
        } catch { /* no db */ }
    }

    useEffect(() => {
        loadData();
    }, []);

    async function handleAcceptTCR(tcrId: string) {
        setAcceptingId(tcrId);
        startTransition(async () => {
            const result = await acceptTCR(tcrId);
            if (result.success) {
                toast.success(result.message);
                setSelectedTcr(null);
                loadData();
            } else {
                toast.error(result.message);
            }
            setAcceptingId(null);
        });
    }

    const pendentes = tcrs.filter((t) => !t.aceito);
    const aceitos = tcrs.filter((t) => t.aceito);

    const modalidadeLabel: Record<string, string> = {
        PRESENCIAL: "Presencial",
        TELETRABALHO_PARCIAL: "Teletrabalho Parcial",
        TELETRABALHO_INTEGRAL: "Teletrabalho Integral",
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                    Termo de Ciência e Responsabilidade
                </h1>
                <p className="text-sm text-zinc-500">
                    TCR — Art. 11, IN Conjunta SEGES-SGPRT/MGI nº 24/2023
                </p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4">
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-amber-400">{pendentes.length}</p>
                        <p className="text-xs text-zinc-500">Pendentes</p>
                    </CardContent>
                </Card>
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-emerald-400">{aceitos.length}</p>
                        <p className="text-xs text-zinc-500">Aceitos</p>
                    </CardContent>
                </Card>
            </div>

            {tcrs.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <FileSignature className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">Nenhum TCR gerado.</p>
                        <p className="text-zinc-600 text-xs mt-1">
                            Os TCRs são gerados automaticamente ao criar Planos de Trabalho.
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
                                <TableHead className="text-zinc-400 hidden md:table-cell">Modalidade</TableHead>
                                <TableHead className="text-zinc-400">Status</TableHead>
                                <TableHead className="text-zinc-400 text-right">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tcrs.map((t) => (
                                <TableRow key={t.id} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">
                                        {t.participanteNome}
                                    </TableCell>
                                    <TableCell className="text-zinc-400 text-xs hidden sm:table-cell">
                                        {t.peuTitulo}
                                    </TableCell>
                                    <TableCell className="text-zinc-400 text-xs hidden md:table-cell">
                                        {modalidadeLabel[t.modalidade] || t.modalidade}
                                    </TableCell>
                                    <TableCell>
                                        {t.aceito ? (
                                            <Badge variant="secondary" className="text-[10px] border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                                                ACEITO
                                            </Badge>
                                        ) : (
                                            <Badge variant="secondary" className="text-[10px] border bg-amber-500/10 text-amber-400 border-amber-500/20">
                                                PENDENTE
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right space-x-1">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setSelectedTcr(t)}
                                            className="text-zinc-400 hover:text-zinc-200 text-xs"
                                        >
                                            <Eye className="h-3 w-3 mr-1" />
                                            Ver
                                        </Button>
                                        {!t.aceito && (
                                            <Button
                                                size="sm"
                                                disabled={acceptingId === t.id}
                                                onClick={() => handleAcceptTCR(t.id)}
                                                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
                                            >
                                                {acceptingId === t.id ? (
                                                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                                ) : (
                                                    <CheckCircle2 className="h-3 w-3 mr-1" />
                                                )}
                                                Aceitar
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}

            {/* TCR Detail Dialog */}
            <Dialog open={!!selectedTcr} onOpenChange={(open) => !open && setSelectedTcr(null)}>
                <DialogContent className="bg-zinc-900 border-zinc-700 max-h-[90vh] overflow-y-auto max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="text-zinc-100 flex items-center gap-2">
                            <FileSignature className="h-5 w-5" />
                            TCR — {selectedTcr?.participanteNome}
                        </DialogTitle>
                        <DialogDescription className="text-zinc-500 text-sm">Detalhes do Termo de Ciência e Responsabilidade.</DialogDescription>
                    </DialogHeader>
                    {selectedTcr && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div>
                                    <span className="text-zinc-500">PEU:</span>
                                    <p className="text-zinc-200">{selectedTcr.peuTitulo}</p>
                                </div>
                                <div>
                                    <span className="text-zinc-500">Modalidade:</span>
                                    <p className="text-zinc-200">
                                        {modalidadeLabel[selectedTcr.modalidade] || selectedTcr.modalidade}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-zinc-500">Status:</span>
                                    <p className={selectedTcr.aceito ? "text-emerald-400" : "text-amber-400"}>
                                        {selectedTcr.aceito ? "Aceito" : "Pendente"}
                                    </p>
                                </div>
                                {selectedTcr.dataAceite && (
                                    <div>
                                        <span className="text-zinc-500">Data Aceite:</span>
                                        <p className="text-zinc-200">
                                            {new Date(selectedTcr.dataAceite).toLocaleDateString("pt-BR")}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Termo Text */}
                            <div className="bg-zinc-800/50 border border-zinc-700 rounded-lg p-4">
                                <pre className="text-zinc-300 text-xs whitespace-pre-wrap font-mono leading-relaxed">
                                    {selectedTcr.termoTexto || "Texto do termo não disponível."}
                                </pre>
                            </div>

                            {!selectedTcr.aceito && (
                                <Button
                                    onClick={() => handleAcceptTCR(selectedTcr.id)}
                                    disabled={acceptingId === selectedTcr.id}
                                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
                                >
                                    {acceptingId === selectedTcr.id ? (
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4 mr-2" />
                                    )}
                                    Aceitar Termo de Ciência e Responsabilidade
                                </Button>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}

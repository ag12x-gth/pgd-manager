"use client";

import { useActionState, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Building2, Plus, Trash2 } from "lucide-react";
import { createOrgao, deleteOrgao, type OrgaoFormState } from "./actions";
import { toast } from "sonner";

type Orgao = {
    id: string;
    nome: string;
    sigla: string;
    codigoSiorg: string | null;
    ativo: boolean;
};

const initialState: OrgaoFormState = { success: false, message: "" };

export default function OrgaosPage() {
    const [orgaos, setOrgaos] = useState<Orgao[]>([]);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [state, formAction, isPending] = useActionState(createOrgao, initialState);

    // Load data on mount
    useEffect(() => {
        async function load() {
            try {
                const res = await fetch("/api/orgaos");
                if (res.ok) setOrgaos(await res.json());
            } catch {
                // DB not available
            }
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

    async function handleDelete(id: string) {
        const result = await deleteOrgao(id);
        if (result.success) {
            toast.success(result.message);
            setOrgaos((prev) => prev.filter((o) => o.id !== id));
        } else {
            toast.error(result.message);
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">Órgãos</h1>
                    <p className="text-sm text-zinc-500">
                        Gestão de órgãos da administração federal
                    </p>
                </div>
                <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                    <DialogTrigger asChild>
                        <Button className="bg-emerald-600 hover:bg-emerald-500 text-white">
                            <Plus className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Novo Órgão</span>
                            <span className="sm:hidden">Novo</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="bg-zinc-900 border-zinc-700">
                        <DialogHeader>
                            <DialogTitle className="text-zinc-100">Cadastrar Órgão</DialogTitle>
                            <DialogDescription className="text-zinc-500 text-sm">Registre um nova órgão da administração federal.</DialogDescription>
                        </DialogHeader>
                        <form action={formAction} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="nome" className="text-zinc-300">Nome</Label>
                                <Input
                                    id="nome"
                                    name="nome"
                                    placeholder="Ministério de..."
                                    required
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
                                {state.errors?.nome && (
                                    <p className="text-xs text-red-400">{state.errors.nome[0]}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="sigla" className="text-zinc-300">Sigla</Label>
                                <Input
                                    id="sigla"
                                    name="sigla"
                                    placeholder="MGI"
                                    required
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
                                {state.errors?.sigla && (
                                    <p className="text-xs text-red-400">{state.errors.sigla[0]}</p>
                                )}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="codigoSiorg" className="text-zinc-300">
                                    Código SIORG <span className="text-zinc-500">(opcional)</span>
                                </Label>
                                <Input
                                    id="codigoSiorg"
                                    name="codigoSiorg"
                                    placeholder="00000"
                                    className="bg-zinc-800 border-zinc-600 text-zinc-100"
                                />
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

            {orgaos.length === 0 ? (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardContent className="p-8 text-center">
                        <Building2 className="h-12 w-12 text-zinc-700 mx-auto mb-4" />
                        <p className="text-zinc-400 text-sm">
                            Nenhum órgão cadastrado ainda.
                        </p>
                        <p className="text-zinc-600 text-xs mt-1">
                            Cadastre o primeiro órgão para começar a configurar o PGD.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <Table>
                        <TableHeader>
                            <TableRow className="border-zinc-800 hover:bg-transparent">
                                <TableHead className="text-zinc-400">Nome</TableHead>
                                <TableHead className="text-zinc-400">Sigla</TableHead>
                                <TableHead className="text-zinc-400 hidden sm:table-cell">SIORG</TableHead>
                                <TableHead className="text-zinc-400 text-right">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {orgaos.map((orgao) => (
                                <TableRow key={orgao.id} className="border-zinc-800 hover:bg-zinc-800/50">
                                    <TableCell className="text-zinc-200 font-medium">{orgao.nome}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="bg-zinc-800 text-zinc-300">
                                            {orgao.sigla}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-zinc-500 hidden sm:table-cell">
                                        {orgao.codigoSiorg || "—"}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="text-zinc-500 hover:text-red-400"
                                            onClick={() => handleDelete(orgao.id)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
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

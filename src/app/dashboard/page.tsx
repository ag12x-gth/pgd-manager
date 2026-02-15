import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Building2,
    Users,
    ClipboardList,
    FileCheck,
    BarChart3,
    AlertTriangle,
    Shield,
    TrendingUp,
    Network,
    Layers,
} from "lucide-react";
import { db } from "@/lib/db";
import {
    orgaos,
    users,
    unidades,
    participantes,
    planoEntregas,
    entregas,
    planoTrabalho,
    avaliacoes,
    consequencias,
} from "@/lib/db/schema";
import { count, eq, sql, isNull, isNotNull } from "drizzle-orm";

async function getDashboardData() {
    try {
        const [
            orgaosCount,
            usersCount,
            unidadesCount,
            participantesCount,
            peusCount,
            peusAtivosCount,
            entregasCount,
            ptpsCount,
            avaliacoesCount,
            consequenciasCount,
            ptpsPlannerCount,
        ] = await Promise.all([
            db.select({ cnt: count() }).from(orgaos),
            db.select({ cnt: count() }).from(users),
            db.select({ cnt: count() }).from(unidades),
            db.select({ cnt: count() }).from(participantes),
            db.select({ cnt: count() }).from(planoEntregas),
            db.select({ cnt: count() }).from(planoEntregas).where(eq(planoEntregas.status, "ATIVO")),
            db.select({ cnt: count() }).from(entregas),
            db.select({ cnt: count() }).from(planoTrabalho),
            db.select({ cnt: count() }).from(avaliacoes),
            db.select({ cnt: count() }).from(consequencias),
            db.select({ cnt: count() }).from(planoTrabalho).where(isNotNull(planoTrabalho.plannerPlanId)),
        ]);

        // Hierarchy distribution
        const hierarchyLevels = await db
            .select({
                nivel: unidades.nivel,
                cnt: count(),
            })
            .from(unidades)
            .groupBy(unidades.nivel)
            .orderBy(unidades.nivel);

        // PEU status distribution
        const peuStatus = await db
            .select({
                status: planoEntregas.status,
                cnt: count(),
            })
            .from(planoEntregas)
            .groupBy(planoEntregas.status)
            .orderBy(planoEntregas.status);

        // Top units by children count
        const topUnits = await db.execute(
            sql`SELECT u.id, u.sigla, u.nome, u.nivel,
                (SELECT count(*) FROM unidades c WHERE c.parent_id = u.id) as children_count,
                (SELECT count(*) FROM plano_entregas pe WHERE pe.unidade_id = u.id) as peu_count,
                (SELECT count(*) FROM participantes p WHERE p.unidade_id = u.id) as participantes_count
                FROM unidades u
                WHERE u.parent_id IS NULL
                ORDER BY u.sigla
                LIMIT 10`
        );

        return {
            orgaos: orgaosCount[0]?.cnt || 0,
            users: usersCount[0]?.cnt || 0,
            unidades: unidadesCount[0]?.cnt || 0,
            participantes: participantesCount[0]?.cnt || 0,
            peus: peusCount[0]?.cnt || 0,
            peusAtivos: peusAtivosCount[0]?.cnt || 0,
            entregas: entregasCount[0]?.cnt || 0,
            ptps: ptpsCount[0]?.cnt || 0,
            avaliacoes: avaliacoesCount[0]?.cnt || 0,
            consequencias: consequenciasCount[0]?.cnt || 0,
            ptpsPlanner: ptpsPlannerCount[0]?.cnt || 0,
            hierarchyLevels,
            peuStatus,
            topUnits: topUnits as any[],
        };
    } catch {
        return {
            orgaos: 0, users: 0, unidades: 0, participantes: 0,
            peus: 0, peusAtivos: 0, entregas: 0, ptps: 0,
            avaliacoes: 0, consequencias: 0, ptpsPlanner: 0,
            hierarchyLevels: [], peuStatus: [], topUnits: [],
        };
    }
}

const nivelLabels: Record<number, string> = {
    1: "Órgão",
    2: "Secretaria",
    3: "Departamento",
    4: "Coord-Geral",
    5: "Coordenação",
    6: "Divisão",
    7: "Seção",
    8: "Sub-seção",
};

const statusColors: Record<string, string> = {
    ATIVO: "bg-emerald-500",
    RASCUNHO: "bg-zinc-500",
    CONCLUIDO: "bg-blue-500",
    CANCELADO: "bg-red-500",
};

export default async function DashboardPage() {
    const data = await getDashboardData();

    const kpis = [
        {
            title: "Órgãos",
            value: data.orgaos.toLocaleString("pt-BR"),
            icon: Building2,
            description: "Cadastrados",
            color: "text-blue-400",
            bgColor: "bg-blue-500/10 border-blue-500/20",
        },
        {
            title: "Unidades",
            value: data.unidades.toLocaleString("pt-BR"),
            icon: Network,
            description: `${(data.hierarchyLevels as any[]).length} níveis`,
            color: "text-indigo-400",
            bgColor: "bg-indigo-500/10 border-indigo-500/20",
        },
        {
            title: "Servidores",
            value: data.users.toLocaleString("pt-BR"),
            icon: Users,
            description: `${data.participantes.toLocaleString("pt-BR")} alocados`,
            color: "text-emerald-400",
            bgColor: "bg-emerald-500/10 border-emerald-500/20",
        },
        {
            title: "Planos Entregas",
            value: data.peus.toLocaleString("pt-BR"),
            icon: ClipboardList,
            description: `${data.peusAtivos} ativos`,
            color: "text-amber-400",
            bgColor: "bg-amber-500/10 border-amber-500/20",
        },
        {
            title: "Planos Trabalho",
            value: data.ptps.toLocaleString("pt-BR"),
            icon: FileCheck,
            description: `${data.entregas.toLocaleString("pt-BR")} entregas`,
            color: "text-purple-400",
            bgColor: "bg-purple-500/10 border-purple-500/20",
        },
        {
            title: "Avaliações",
            value: data.avaliacoes.toLocaleString("pt-BR"),
            icon: BarChart3,
            description: `${data.consequencias} consequências`,
            color: "text-cyan-400",
            bgColor: "bg-cyan-500/10 border-cyan-500/20",
        },
    ];

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/20 border border-emerald-500/30">
                    <Shield className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-zinc-100">
                        Dashboard PGD
                    </h1>
                    <p className="text-sm text-zinc-500">
                        Programa de Gestão e Desempenho — Visão Geral
                    </p>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {kpis.map((kpi) => (
                    <Card
                        key={kpi.title}
                        className="border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900/80 transition-colors"
                    >
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between mb-3">
                                <div
                                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${kpi.bgColor}`}
                                >
                                    <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
                                </div>
                            </div>
                            <p className="text-2xl font-bold text-zinc-100">{kpi.value}</p>
                            <p className="text-xs text-zinc-500 mt-1">{kpi.title}</p>
                            <p className="text-[10px] text-zinc-600 mt-0.5">{kpi.description}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Info Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Hierarchy Distribution */}
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                            <Layers className="h-4 w-4 text-indigo-400" />
                            Estrutura Hierárquica
                        </CardTitle>
                        <CardDescription className="text-zinc-500">
                            Distribuição por nível organizacional
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                        {(data.hierarchyLevels as any[]).map((level: any) => {
                            const maxCnt = Math.max(...(data.hierarchyLevels as any[]).map((l: any) => Number(l.cnt)));
                            const pct = (Number(level.cnt) / maxCnt) * 100;
                            return (
                                <div key={level.nivel} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-zinc-400">
                                            N{level.nivel} — {nivelLabels[Number(level.nivel)] || `Nível ${level.nivel}`}
                                        </span>
                                        <span className="text-zinc-300 font-medium">{Number(level.cnt).toLocaleString("pt-BR")}</span>
                                    </div>
                                    <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </CardContent>
                </Card>

                {/* PEU Status Distribution */}
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-emerald-400" />
                            Planos de Entregas — Status
                        </CardTitle>
                        <CardDescription className="text-zinc-500">
                            Distribuição por status atual
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {(data.peuStatus as any[]).map((s: any) => (
                            <div key={s.status} className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <div className={`h-2.5 w-2.5 rounded-full ${statusColors[s.status] || "bg-zinc-500"}`} />
                                    <span className="text-sm text-zinc-300">{s.status}</span>
                                </div>
                                <Badge variant="secondary" className="bg-zinc-800 text-zinc-400">
                                    {Number(s.cnt).toLocaleString("pt-BR")}
                                </Badge>
                            </div>
                        ))}
                        <div className="text-[10px] text-zinc-600 mt-2 pt-2 border-t border-zinc-800">
                            Total: {data.peus} PEUs • {data.entregas.toLocaleString("pt-BR")} entregas vinculadas
                        </div>
                    </CardContent>
                </Card>

                {/* Vedações Ativas */}
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-400" />
                            Regras de Vedação Ativas
                        </CardTitle>
                        <CardDescription className="text-zinc-500">
                            Restrições legais em vigor
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/10">
                            <p className="font-medium text-amber-400 text-xs">Art. 10 §2º — IN 24</p>
                            <p className="text-zinc-400 text-xs mt-1">
                                Estágio Probatório: 1 ano sem teletrabalho
                            </p>
                        </div>
                        <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/10">
                            <p className="font-medium text-amber-400 text-xs">Art. 10 §3º — IN 24</p>
                            <p className="text-zinc-400 text-xs mt-1">
                                Movimentação: 6 meses presencial obrigatório
                            </p>
                        </div>
                        <div className="p-3 rounded-lg bg-red-500/5 border border-red-500/10">
                            <p className="font-medium text-red-400 text-xs">Art. 18 — IN 52</p>
                            <p className="text-zinc-400 text-xs mt-1">
                                Banco de Horas: VEDADO no PGD
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Root Units Overview */}
            {(data.topUnits as any[]).length > 0 && (
                <Card className="border-zinc-800 bg-zinc-900/50">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-blue-400" />
                            Unidades Raiz
                        </CardTitle>
                        <CardDescription className="text-zinc-500">
                            Órgãos e secretarias de nível superior
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-xs text-zinc-500 border-b border-zinc-800">
                                        <th className="text-left py-2 pr-4">Sigla</th>
                                        <th className="text-left py-2 pr-4">Nome</th>
                                        <th className="text-center py-2 px-2">Nível</th>
                                        <th className="text-center py-2 px-2">Sub-unidades</th>
                                        <th className="text-center py-2 px-2">PEUs</th>
                                        <th className="text-center py-2 px-2">Participantes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(data.topUnits as any[]).map((u: any) => (
                                        <tr key={u.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/30">
                                            <td className="py-2 pr-4">
                                                <Badge variant="secondary" className="bg-blue-500/10 text-blue-400 border border-blue-500/20">
                                                    {u.sigla}
                                                </Badge>
                                            </td>
                                            <td className="py-2 pr-4 text-zinc-300 max-w-[300px] truncate">{u.nome}</td>
                                            <td className="py-2 px-2 text-center">
                                                <Badge variant="secondary" className="bg-indigo-500/10 text-indigo-400 text-[10px]">
                                                    N{u.nivel}
                                                </Badge>
                                            </td>
                                            <td className="py-2 px-2 text-center text-zinc-400">{Number(u.children_count).toLocaleString("pt-BR")}</td>
                                            <td className="py-2 px-2 text-center text-zinc-400">{Number(u.peu_count)}</td>
                                            <td className="py-2 px-2 text-center text-zinc-400">{Number(u.participantes_count)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Microsoft Planner Status */}
            <Card className="border-zinc-800 bg-zinc-900/50">
                <CardContent className="p-4 flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 border border-blue-500/20">
                        <svg className="h-4 w-4 text-blue-400" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                        </svg>
                    </div>
                    <div className="flex-1">
                        <p className="text-sm font-medium text-zinc-300">
                            Integração Microsoft Planner
                        </p>
                        <p className="text-xs text-zinc-500">
                            {data.ptpsPlanner > 0
                                ? `${data.ptpsPlanner} plano${data.ptpsPlanner > 1 ? "s" : ""} sincronizado${data.ptpsPlanner > 1 ? "s" : ""} via Graph API`
                                : "Planos de Trabalho sincronizados via Graph API"}
                        </p>
                    </div>
                    <Badge
                        variant="secondary"
                        className={data.ptpsPlanner > 0
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : "bg-amber-500/10 text-amber-400 border border-amber-500/20"}
                    >
                        {data.ptpsPlanner > 0 ? "Conectado" : "Sem planos vinculados"}
                    </Badge>
                </CardContent>
            </Card>
        </div>
    );
}

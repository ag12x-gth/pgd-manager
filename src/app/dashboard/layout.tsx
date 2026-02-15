"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
    Building2,
    Users,
    ClipboardList,
    FileCheck,
    BarChart3,
    AlertTriangle,
    LayoutDashboard,
    Briefcase,
    LogOut,
    Menu,
    X,
    Shield,
    FileSignature,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useState } from "react";

const menuItems = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/dashboard/orgaos", label: "Órgãos", icon: Building2 },
    { href: "/dashboard/unidades", label: "Unidades", icon: Briefcase },
    { href: "/dashboard/participantes", label: "Participantes", icon: Users },
    { href: "/dashboard/plano-entregas", label: "Plano de Entregas", icon: ClipboardList },
    { href: "/dashboard/plano-trabalho", label: "Plano de Trabalho", icon: FileCheck },
    { href: "/dashboard/tcr", label: "TCR", icon: FileSignature },
    { href: "/dashboard/avaliacoes", label: "Avaliações", icon: BarChart3 },
    { href: "/dashboard/consequencias", label: "Consequências", icon: AlertTriangle },
];

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="min-h-screen bg-zinc-950 text-zinc-100">
            {/* Mobile Header */}
            <header className="sticky top-0 z-50 flex items-center justify-between border-b border-zinc-800 bg-zinc-900/95 backdrop-blur-sm px-4 py-3 md:hidden">
                <div className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-emerald-400" />
                    <span className="font-bold text-sm">PGD Manager</span>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="text-zinc-400"
                >
                    {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </Button>
            </header>

            <div className="flex">
                {/* Sidebar */}
                <aside
                    className={cn(
                        "fixed inset-y-0 left-0 z-40 w-64 border-r border-zinc-800 bg-zinc-900 transition-transform duration-200 md:relative md:translate-x-0",
                        sidebarOpen ? "translate-x-0" : "-translate-x-full"
                    )}
                >
                    {/* Desktop Logo */}
                    <div className="hidden md:flex items-center gap-3 px-6 py-5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600/20 border border-emerald-500/30">
                            <Shield className="h-5 w-5 text-emerald-400" />
                        </div>
                        <div>
                            <h1 className="font-bold text-sm text-zinc-100">PGD Manager</h1>
                            <p className="text-[10px] text-zinc-500">Gestão e Desempenho</p>
                        </div>
                    </div>

                    <Separator className="bg-zinc-800 hidden md:block" />

                    {/* Navigation */}
                    <nav className="flex flex-col gap-1 px-3 py-4">
                        {menuItems.map((item) => {
                            const isActive =
                                pathname === item.href ||
                                (item.href !== "/dashboard" && pathname.startsWith(item.href));
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setSidebarOpen(false)}
                                    className={cn(
                                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                                        isActive
                                            ? "bg-emerald-600/15 text-emerald-400 border border-emerald-500/20"
                                            : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                                    )}
                                >
                                    <item.icon className="h-4 w-4 shrink-0" />
                                    {item.label}
                                </Link>
                            );
                        })}
                    </nav>

                    {/* Logout */}
                    <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-zinc-800">
                        <Button
                            variant="ghost"
                            className="w-full justify-start text-zinc-500 hover:text-red-400 hover:bg-red-500/10"
                            onClick={() => signOut({ callbackUrl: "/login" })}
                        >
                            <LogOut className="h-4 w-4 mr-2" />
                            Sair
                        </Button>
                    </div>
                </aside>

                {/* Overlay for mobile sidebar */}
                {sidebarOpen && (
                    <div
                        className="fixed inset-0 z-30 bg-black/60 md:hidden"
                        onClick={() => setSidebarOpen(false)}
                    />
                )}

                {/* Main Content */}
                <main className="flex-1 min-h-screen">
                    <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}

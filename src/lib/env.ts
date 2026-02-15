import { z } from "zod";

const envSchema = z.object({
    DATABASE_URL: z.string().url("DATABASE_URL is required"),
    NEXTAUTH_URL: z.string().url("NEXTAUTH_URL is required"),
    NEXTAUTH_SECRET: z.string().min(1, "NEXTAUTH_SECRET is required"),
    AZURE_AD_CLIENT_ID: z.string().optional().default(""),
    AZURE_AD_CLIENT_SECRET: z.string().optional().default(""),
    AZURE_AD_TENANT_ID: z.string().optional().default(""),
});

export const env = envSchema.parse(process.env);

export function isMicrosoftConfigured(): boolean {
    return !!(
        env.AZURE_AD_CLIENT_ID &&
        env.AZURE_AD_CLIENT_SECRET &&
        env.AZURE_AD_TENANT_ID
    );
}

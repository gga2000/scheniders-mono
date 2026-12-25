"use client";

import { cn } from "@scheniders/shared";
import type { CSSProperties, ReactNode } from "react";

interface SkeletonProps {
    className?: string;
    style?: CSSProperties;
}

// Generic skeleton base
export function Skeleton({ className, style }: SkeletonProps) {
    return (
        <div
            className={cn(
                "rounded-md bg-[var(--card-border)]/50 border border-white/5 relative overflow-hidden shimmer-effect",
                className
            )}
            style={style}
        >
            <div className="absolute inset-0 [transform:translateX(-100%)] motion-sweep bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>
    );
}

// Stat cards skeleton (for dashboard/analytics)
export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: count }).map((_, i) => (
                <div
                    key={i}
                    className="bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] p-6 space-y-3"
                >
                    <div className="flex items-center justify-between">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-8 w-8 rounded-lg" />
                    </div>
                    <Skeleton className="h-8 w-32" />
                    <Skeleton className="h-3 w-24" />
                </div>
            ))}
        </div>
    );
}

// Chart skeleton
export function ChartSkeleton({ height = "h-64" }: { height?: string }) {
    return (
        <div className={cn("bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] p-6", height)}>
            <div className="flex items-center justify-between mb-4">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
            <div className="flex items-end justify-between gap-2 h-[calc(100%-60px)]">
                {Array.from({ length: 12 }).map((_, i) => (
                    <Skeleton
                        key={i}
                        className="flex-1"
                        style={{
                            // Deterministic "random" height based on index to prevent hydration mismatch
                            height: `${((Math.sin(i) + 1) * 30) + 20}%`
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

// Table skeleton
export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
    return (
        <div className="bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] overflow-hidden">
            {/* Header */}
            <div className="flex items-center gap-4 p-4 border-b border-[var(--card-border)] bg-[var(--background)]">
                {Array.from({ length: cols }).map((_, i) => (
                    <Skeleton key={i} className="h-4 flex-1" />
                ))}
            </div>
            {/* Rows */}
            {Array.from({ length: rows }).map((_, rowIndex) => (
                <div
                    key={rowIndex}
                    className="flex items-center gap-4 p-4 border-b border-[var(--card-border)] last:border-0"
                >
                    {Array.from({ length: cols }).map((_, colIndex) => (
                        <Skeleton
                            key={colIndex}
                            className={cn(
                                "h-4 flex-1",
                                colIndex === 0 && "w-8 flex-none rounded-full"
                            )}
                        />
                    ))}
                </div>
            ))}
        </div>
    );
}

// Customer card skeleton
export function CustomerCardSkeleton({ count = 3 }: { count?: number }) {
    return (
        <div className="space-y-3">
            {Array.from({ length: count }).map((_, i) => (
                <div
                    key={i}
                    className="bg-[var(--card-bg)] rounded-2xl border border-[var(--card-border)] p-4 flex items-center gap-4"
                >
                    <Skeleton className="w-12 h-12 rounded-full flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                        <Skeleton className="h-5 w-32" />
                        <Skeleton className="h-4 w-24" />
                    </div>
                    <div className="text-right space-y-2">
                        <Skeleton className="h-5 w-20" />
                        <Skeleton className="h-4 w-16" />
                    </div>
                </div>
            ))}
        </div>
    );
}

// Customer Deep Profile Skeleton (for right pane or detailed view)
export function CustomerProfileSkeleton() {
    return (
        <div className="w-full h-full flex flex-col space-y-8 animate-in fade-in duration-500">
            {/* Header Info */}
            <div className="flex items-start gap-6">
                <Skeleton className="w-24 h-24 rounded-3xl" />
                <div className="flex-1 space-y-3 pt-2">
                    <Skeleton className="h-8 w-1/3" />
                    <Skeleton className="h-5 w-1/4" />
                    <div className="flex gap-2 pt-2">
                        <Skeleton className="h-6 w-16 rounded-full" />
                        <Skeleton className="h-6 w-20 rounded-full" />
                    </div>
                </div>
            </div>

            {/* Bento Metrics Skeletons */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="border border-[var(--card-border)] bg-[var(--background)] rounded-2xl p-5 space-y-3">
                        <Skeleton className="h-10 w-10 rounded-xl" />
                        <Skeleton className="h-6 w-24" />
                        <Skeleton className="h-4 w-16" />
                    </div>
                ))}
            </div>

            {/* Timeline/Main Content Skeleton */}
            <div className="flex-1 border border-[var(--card-border)] bg-[var(--background)] rounded-2xl p-6">
                <div className="flex items-center justify-between mb-8">
                    <Skeleton className="h-6 w-32" />
                    <Skeleton className="h-8 w-24 rounded-lg" />
                </div>

                {/* Fake Timeline */}
                <div className="space-y-6">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="flex gap-4">
                            <div className="flex flex-col items-center">
                                <Skeleton className="w-4 h-4 rounded-full" />
                                <div className="w-0.5 h-16 bg-[var(--card-border)] mt-2" />
                            </div>
                            <div className="flex-1 space-y-2 pt-1">
                                <Skeleton className="h-5 w-40" />
                                <Skeleton className="h-4 w-full max-w-md" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

// Page loading skeleton
export function PageSkeleton({ stats = <StatCardsSkeleton /> }: { stats?: ReactNode }) {
    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="space-y-2">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-32" />
                </div>
                <div className="flex gap-3">
                    <Skeleton className="h-10 w-28 rounded-xl" />
                    <Skeleton className="h-10 w-28 rounded-xl" />
                </div>
            </div>

            {/* Stats */}
            {stats}

            {/* Content */}
            <div className="grid lg:grid-cols-2 gap-6">
                <ChartSkeleton />
                <ChartSkeleton />
            </div>
        </div>
    );
}

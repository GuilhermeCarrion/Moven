"use client";

import { ProtectedStudentRoute } from "@/components/student/ProtectedStudentRoute";
import { StudentBottomNav } from "@/components/student/StudentBottomNav";
import { StudentTopNav } from "@/components/student/StudentTopNav";
import { StudentHeader } from "@/components/student/StudentHeader";
import { useStudentAcademy } from "@/hooks/useStudentAcademy";
import { DEFAULT_BRAND } from "@/lib/brand";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: academy, isLoading } = useStudentAcademy();

  return (
    <ProtectedStudentRoute>
      <div
        className="mv-app mv-canvas relative min-h-svh"
        style={
          {
            "--mv-brand": academy?.brandColor ?? DEFAULT_BRAND,
          } as React.CSSProperties
        }
      >
        {/* espera a cor para não piscar o azul antes da cor da academia */}
        {!isLoading && (
          <>
            <StudentTopNav />

            {/* pb-28: espaço da barra flutuante do celular */}
            <main className="relative mx-auto w-full max-w-xl px-4 pb-28 pt-5 sm:px-6 lg:max-w-2xl lg:pb-12 lg:pt-28">
              <StudentHeader />
              {children}
            </main>

            <StudentBottomNav />
          </>
        )}
      </div>
    </ProtectedStudentRoute>
  );
}

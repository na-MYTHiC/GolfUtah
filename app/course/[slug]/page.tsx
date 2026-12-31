import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { COURSES } from "@/lib/courses.data";
import { PinnedWaiting, Screen, Waiting } from "@/app/components/frame";
import { CourseDetail } from "./course-detail";

type Params = { params: Promise<{ slug: string }> };

/** One page per course, all written out at build time. */
export function generateStaticParams() {
  return COURSES.map((course) => ({ slug: course.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const course = COURSES.find((c) => c.slug === slug);
  return course
    ? {
        title: `${course.name} tee times, GolfUtah`,
        description: `Open tee times at ${course.name} in ${course.city}, Utah.`,
      }
    : {};
}

export default async function CoursePage({ params }: Params) {
  const { slug } = await params;
  const course = COURSES.find((c) => c.slug === slug);
  if (!course) notFound();

  const { name, city, county, bookingUrl } = course;
  return (
    <Suspense
      fallback={
        <Screen
          title={
            <div className="px-12 pb-2 pt-2.5">
              <h1 className="wide text-xl font-extrabold leading-tight">{name}</h1>
              <p className="mt-0.5 text-sm text-ink-2">
                {city}, {county} County
              </p>
              <p className="text-sm">&nbsp;</p>
            </div>
          }
          pinned={<PinnedWaiting />}
        >
          <Waiting />
        </Screen>
      }
    >
      <CourseDetail {...{ slug, name, city, county, bookingUrl }} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { COURSES } from "@/lib/courses.data";
import { CourseDirectory } from "./directory";

export const metadata: Metadata = { title: "Courses, GolfUtah" };

export default function CoursesPage() {
  return (
    <CourseDirectory
      courses={COURSES.map(({ slug, name, city, county, latitude, longitude }) => ({
        slug,
        name,
        city,
        county,
        lat: latitude,
        lon: longitude,
      }))}
    />
  );
}

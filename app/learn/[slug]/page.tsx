import { notFound } from "next/navigation";
import RestaurantLessonPage from "@/components/RestaurantLessonPage";
import { restaurantLessons } from "@/data/restaurant-lessons";

export function generateStaticParams() {
  return restaurantLessons.map(({ slug }) => ({ slug }));
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lesson = restaurantLessons.find(item => item.slug === slug);
  if (!lesson) notFound();
  return <RestaurantLessonPage lesson={lesson} />;
}

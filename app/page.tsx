import { DeliveryForm } from "@/components/delivery-form";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold tracking-tight">Request Hay Delivery</h1>
      <p className="mt-1 mb-6 text-base text-zinc-700">
        Farmers Direct Hay and Feed. Tell us what you need and see your delivery fee.
      </p>
      <DeliveryForm />
    </main>
  );
}

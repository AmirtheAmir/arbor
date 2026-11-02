import { OverviewTitle } from "@/components/atoms/OverviewTitle";
import type { ExternalService } from "@/types/repository";

export function OverviewExternalServices({ services }: { services: ExternalService[] }) {
  return (
    <OverviewTitle
      title="External services"
      fullWidth
      value={services.length > 0 ? (
        <div className="flex w-full flex-col gap-2">
          {services.map((service) => (
            <div key={service.name} className="flex w-full min-w-0 items-start gap-2">
              <span>{service.name}</span>
              <span className="ml-auto min-w-0 break-all text-right">{JSON.stringify(service.operations)}</span>
            </div>
          ))}
        </div>
      ) : "-"}
    />
  );
}

import type * as React from "react"
import { cn } from "cn"
import { Slider as SliderPrimitive } from "radix-ui"

/** One thumb for each value. With no value, the thumbs sit at both ends. */
function thumbValues(value: number[] | undefined, fallback: number[] | undefined, ends: number[]) {
  return value ?? fallback ?? ends
}

function SliderThumbs({ count, label }: { count: number; label: string | undefined }) {
  return Array.from({ length: count }, (_, index) => (
    <SliderPrimitive.Thumb
      data-slot="slider-thumb"
      key={index}
      aria-label={label}
      className="relative block size-3 shrink-0 rounded-full border border-ring bg-card ring-ring/50 transition-shadow select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
    />
  ))
}

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabel,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & { thumbLabel?: string }) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col",
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-full bg-muted data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute bg-primary select-none data-horizontal:h-full data-vertical:w-full"
        />
      </SliderPrimitive.Track>
      <SliderThumbs count={thumbValues(value, defaultValue, [min, max]).length} label={thumbLabel} />
    </SliderPrimitive.Root>
  )
}

export { Slider }

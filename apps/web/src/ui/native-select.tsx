import type { VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { controlVariants } from '@/ui/control';

type NativeSelectProps = Omit<ComponentProps<'select'>, 'size'> & VariantProps<typeof controlVariants>;

function NativeSelect({ className, size, tone, ...props }: NativeSelectProps) {
  return <select className={cn(controlVariants({ size, tone }), className)} {...props} />;
}

export { NativeSelect };

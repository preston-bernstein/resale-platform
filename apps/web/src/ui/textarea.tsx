import type { VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { controlVariants } from '@/ui/control';

type TextareaProps = Omit<ComponentProps<'textarea'>, 'size'> & VariantProps<typeof controlVariants>;

function Textarea({ className, size, tone, ...props }: TextareaProps) {
  return <textarea className={cn(controlVariants({ size, tone }), className)} {...props} />;
}

export { Textarea };

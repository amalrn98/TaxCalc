import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'motion/react';

interface AnimatedNumberProps {
  value: number;
  formatter: (val: number) => string;
  className?: string;
  'data-testid'?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  formatter,
  className,
  'data-testid': testId,
}) => {
  const [displayValue, setDisplayValue] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const from = prevValueRef.current;
    prevValueRef.current = value;
    if (from === value) {
      setDisplayValue(value);
      return;
    }

    const controls = animate(from, value, {
      duration: 0.35,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplayValue(latest),
      onComplete: () => setDisplayValue(value),
    });

    return () => controls.stop();
  }, [value]);

  return (
    <span data-testid={testId} className={className}>
      {formatter(displayValue)}
    </span>
  );
};

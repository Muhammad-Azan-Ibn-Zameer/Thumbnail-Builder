import { motion } from 'framer-motion';

export default function GlobalLoader() {
  return (
    <>
    <div className="left-0 right-0 top-0 z-20 fixed inset-0 flex flex-col gap-10 justify-center items-center bg-[rgba(0,0,0,0.5)] w-full" >
    <div className="flex items-center justify-center space-x-1">
      {[...Array(7)].map((_, index) => (
        <motion.div
          key={index}
          className="h-12 w-3 rounded-full bg-[var(--orange)]"
          animate={{
            scaleY: [0.5, 1.5, 0.5],
            scaleX: [1, 0.8, 1],
            translateY: ['0%', '-15%', '0%'],
          }}
          transition={{
            duration: 1,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: index * 0.1,
          }}
        />
      ))}
    </div>
    </div>
   
    </>
    
  );
}

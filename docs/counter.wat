(module
  ;; Bytes 0..3 hold the atomic total for this page. No memory is exported.
  (memory 1 1 shared)
  ;; Complete one update and return the new total, like counter inc.
  (func (export "inc") (result i32)
    (i32.add
      (i32.atomic.rmw.add (i32.const 0) (i32.const 1))
      (i32.const 1)))
  ;; Start a fresh schedule.
  (func (export "reset")
    (i32.atomic.store (i32.const 0) (i32.const 0))))

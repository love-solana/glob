# Eddy viscosity model: nu_t = C_mu k^2 / epsilon

## Spec

Closure for the standard k-epsilon model (Launder-Spalding):

- nu_t = C_mu * k^2 / epsilon
- C_mu = 0.09
- Effective viscosity: nu_eff = nu + nu_t

Inputs: cell-centered fields `k` and `epsilon`. Output: cell-centered `nu_t`, interpolated to faces for the momentum diffusion term.

## Implementation notes

- Bound `k` and `epsilon` from below (e.g. 1e-10) to avoid division by zero.
- Optionally limit `nu_t / nu` to a large upper bound (e.g. 1e5) for robustness.
- Update `nu_t` once per outer iteration, after the k and epsilon solves.

## Acceptance criteria

- [ ] Uniform k, epsilon fields give the analytic uniform nu_t
- [ ] No NaN or Inf when k or epsilon is zero (bounding works)
- [ ] nu_t is non-negative everywhere

## Benchmark

Decaying homogeneous isotropic turbulence: k(t) should follow k ~ t^-n with n close to 1.3 for the standard model.

import type { components as Spring } from './upstream';
import type { WorkflowContracts, PublicProblem, SpringContracts } from '@inho-team/iknow-front/contracts';
import type { components } from './api';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;
type Wire<T> = { [K in keyof T]: T[K] };
type BffContracts = WorkflowContracts & { Problem: PublicProblem };
export type ContractParity = Assert<Equal<Wire<BffContracts>, components['schemas']>>;
export type SpringParity = Assert<Equal<Wire<SpringContracts>, Spring['schemas']>>;

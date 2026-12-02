export const SAMPLE_MATERIALS = [
  {
    id: "sample-neural-nets",
    title: "CS229 Lecture Notes: Backpropagation, Optimization & Regularization",
    content: `# Forward Pass and Computational Graphs
A neural network computes a composition of affine transformations and non-linear activation functions. Without non-linear activations (such as ReLU, GELU, or tanh), stacking multiple linear layers collapses mathematically into a single linear transformation, regardless of network depth.

In a single hidden layer network, pre-activations are z = Wx + b and activations are a = sigma(z). During the forward pass, intermediate activations z and a must be cached in memory because they are required to compute local gradients during the backward pass.

# Backpropagation and the Chain Rule
Backpropagation is an efficient application of reverse-mode automatic differentiation using the multivariable chain rule. Instead of recomputing derivatives from scratch for every parameter, it propagates an upstream error signal (delta = dL/dz) backward from the output loss to earlier layers.

For a linear layer z = Wx + b, given upstream gradient dL/dz:
- The weight gradient is dL/dW = (dL/dz) * x^T. Notice that it depends directly on the cached forward input x.
- The bias gradient is dL/db = sum of dL/dz across the batch.
- The gradient passed to the previous layer is dL/dx = W^T * (dL/dz).

A common misconception is that backpropagation updates weights directly. In reality, backpropagation only computes the gradients (dL/dW); an optimizer such as SGD or Adam performs the actual parameter update step.

# Vanishing and Exploding Gradients
When training deep networks, multiplying many Jacobian matrices along the backward path can cause gradients to shrink exponentially toward zero (vanishing) or grow uncontrollably (exploding).

Sigmoid and tanh activations saturate for large magnitude inputs, where their derivative approaches zero (for sigmoid, the maximum derivative is 0.25 at z = 0). Consequently, early layers learn extremely slowly. ReLU (max(0, z)) mitigates vanishing gradients for positive inputs because its derivative is constant at 1, though neurons stuck at z < 0 can suffer from the "dying ReLU" problem where gradient flow becomes permanently zero.

Residual connections (skip connections, y = F(x) + x) solve degradation in deep networks by creating an additive gradient highway: dL/dx = dL/dy * (dF/dx + I). Even if dF/dx is small, the identity term I allows gradients to flow unimpeded to early layers.

# Generalization, Bias-Variance Trade-off, and Regularization
Generalization measures performance on unseen test data rather than training data. High bias leads to underfitting (the model is too simple to capture the underlying signal, causing high training and validation error). High variance leads to overfitting (the model memorizes noise in the training set, giving low training error but high validation error).

Regularization techniques constrain model capacity to reduce variance:
- L2 Regularization (Weight Decay) adds (lambda/2) * ||W||^2 to the loss, penalizing large weights smoothly and encouraging diffuse weight distributions.
- L1 Regularization adds lambda * ||W||_1, driving small weights to exactly zero and producing sparse models.
- Dropout randomly zeroes out neuron activations with probability p during training, preventing co-adaptation of features. Importantly, dropout is disabled at inference time, and activations are scaled (typically via inverted dropout during training by dividing by 1 - p) so expected values match between training and testing.

# Adam Optimizer vs. Stochastic Gradient Descent (SGD)
Vanilla SGD updates parameters uniformly along the negative mini-batch gradient: W <- W - eta * g. Adding momentum accumulates an exponentially decaying moving average of past gradients to dampen oscillations in narrow ravines.

Adam (Adaptive Moment Estimation) maintains two per-parameter moving averages: the first moment m_t (mean of gradients, like momentum) and the second moment v_t (uncentered variance of squared gradients). Because m_0 and v_0 are initialized to zero, they are biased toward zero in early steps, so Adam applies bias correction: m_hat = m_t / (1 - beta1^t) and v_hat = v_t / (1 - beta2^t). Parameters with consistently large gradients receive smaller effective step sizes, while sparse features receive larger updates.`,
  },
  {
    id: "sample-cellular-respiration",
    title: "BIO101 Study Guide: Cellular Respiration & Oxidative Phosphorylation",
    content: `# Overview of Cellular Respiration
Cellular respiration oxidizes glucose (C6H12O6) to harvest chemical energy in the form of ATP. It is not a single combustion step; instead, energy is released gradually through coupled redox reactions across four stages: Glycolysis, Pyruvate Oxidation, the Citric Acid Cycle (Krebs Cycle), and Oxidative Phosphorylation.

A frequent mistake is thinking oxygen is used in glycolysis or the Krebs cycle directly. Oxygen only acts as the final electron acceptor at the very end of the Electron Transport Chain (Complex IV). However, without oxygen, the electron transport chain backs up, NADH and FADH2 cannot be re-oxidized to NAD+ and FAD, and both pyruvate oxidation and the Krebs cycle halt due to lack of electron carriers.

# Glycolysis (Cytosol)
Glycolysis occurs in the cytosol and does not require oxygen (anaerobic). One 6-carbon glucose molecule is split into two 3-carbon pyruvate molecules.
- Energy investment phase: 2 ATP are consumed to phosphorylate glucose and trap it inside the cell.
- Energy payoff phase: 4 ATP are produced via substrate-level phosphorylation, plus 2 NADH.
- Net yield per glucose: 2 pyruvate, 2 net ATP, and 2 NADH.

Under anaerobic conditions, fermentation regenerates NAD+ from NADH (converting pyruvate into lactate in animal muscle or ethanol + CO2 in yeast) so glycolysis can continue producing 2 ATP per glucose. Fermentation itself generates zero additional ATP.

# Pyruvate Oxidation and the Citric Acid Cycle (Mitochondrial Matrix)
In eukaryotes, pyruvate is transported into the mitochondrial matrix and oxidized by the pyruvate dehydrogenase complex into Acetyl-CoA (2 carbons), releasing 1 CO2 and producing 1 NADH per pyruvate (so 2 CO2 and 2 NADH per glucose).

Each Acetyl-CoA enters the Citric Acid Cycle by combining with 4-carbon oxaloacetate to form 6-carbon citrate. Over one turn of the cycle, citrate is oxidized back to oxaloacetate, releasing 2 CO2 and generating 3 NADH, 1 FADH2, and 1 GTP/ATP (via substrate-level phosphorylation). Because each glucose yields two Acetyl-CoA molecules, the cycle turns twice per glucose.

# Oxidative Phosphorylation: Electron Transport & Chemiosmosis
Oxidative phosphorylation takes place across the inner mitochondrial membrane and generates the vast majority of cellular ATP (~26–28 ATP per glucose).
1. Electron Transport Chain (ETC): NADH donates high-energy electrons to Complex I, while FADH2 donates electrons at a lower energy level to Complex II (bypassing Complex I, which is why FADH2 pumps fewer protons and yields less ATP than NADH). As electrons pass down Complexes I, III, and IV toward O2 (forming H2O), energy released is used to pump H+ ions from the mitochondrial matrix into the intermembrane space.
2. Chemiosmosis: Pumping H+ creates an electrochemical gradient called the proton-motive force (both a pH gradient and an electrical voltage across the inner membrane). Protons flow back into the matrix down their gradient through ATP synthase, driving conformational changes that phosphorylate ADP + Pi into ATP.

If an uncoupling agent (like DNP or UCP1 thermogenin in brown fat) makes the inner mitochondrial membrane leaky to H+, electrons still flow down the ETC and O2 is still consumed, but the proton gradient dissipates as heat instead of driving ATP synthesis.`,
  },
];
